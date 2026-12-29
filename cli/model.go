package main

import (
	"fmt"
	"os"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/log"
)

type viewState int

const (
	viewMenu viewState = iota
	viewDevices
	viewIPInput
	viewWorking
	viewResult
)

type doneMsg struct {
	title string
	lines []string
	err   error
}

type model struct {
	cursor   int
	choices  []string
	state    viewState
	adbPath  string
	adbErr   error
	devices  []adbDevice
	ipInput  string
	status   string
	result   doneMsg
	logger   *log.Logger
	quitting bool
}

func initialModel(logger *log.Logger) model {
	adb, err := findADB()
	var devs []adbDevice
	if err == nil {
		devs, _ = listADBDevices(adb)
	}
	return model{
		choices: []string{
			"Install / Update on Android TV / Google TV / Fire TV",
			"Connect a TV by IP address (ADB :5555)",
			"Check connected TVs & local tools",
			"Quit",
		},
		state:   viewMenu,
		adbPath: adb,
		adbErr:  err,
		devices: devs,
		logger:  logger,
	}
}

func (m model) Init() tea.Cmd { return nil }

func runInstallCmd(adb, serial string) tea.Cmd {
	return func() tea.Msg {
		lines := []string{}
		apkPath := hasLocalAPK()
		cleanup := false
		if apkPath == "" {
			url, err := fetchLatestAPKURL()
			if err != nil {
				return doneMsg{title: "Download failed", err: err}
			}
			tmp, err := os.CreateTemp("", "freeyourtv-*.apk")
			if err != nil {
				return doneMsg{title: "Temp file error", err: err}
			}
			apkPath = tmp.Name()
			tmp.Close()
			cleanup = true
			if err := downloadFile(url, apkPath); err != nil {
				os.Remove(apkPath)
				return doneMsg{title: "APK download failed", err: err}
			}
			lines = append(lines, "Downloaded latest APK from GitHub Releases.")
		} else {
			lines = append(lines, fmt.Sprintf("Using local build: %s", apkPath))
		}
		if cleanup {
			defer os.Remove(apkPath)
		}
		if err := installAndLaunchAPK(adb, serial, apkPath); err != nil {
			return doneMsg{title: "Install failed", lines: lines, err: err}
		}
		lines = append(lines,
			fmt.Sprintf("Installed %s on %s (settings kept).", androidPkg, serial),
			"Launched FreeYourTV on your TV.",
		)
		return doneMsg{title: "Ready to watch!", lines: lines}
	}
}

func runConnectCmd(adb, ip string) tea.Cmd {
	return func() tea.Msg {
		out, err := connectADB(adb, ip)
		if err != nil {
			return doneMsg{title: "Connection failed", lines: []string{out}, err: err}
		}
		return doneMsg{title: "Connected to TV", lines: []string{out}}
	}
}

func (m model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case doneMsg:
		m.state = viewResult
		m.result = msg
		if m.adbErr == nil {
			m.devices, _ = listADBDevices(m.adbPath)
		}
		if msg.err != nil {
			m.logger.Error(msg.title, "err", msg.err)
		} else {
			m.logger.Info(msg.title)
		}
		return m, nil

	case tea.KeyMsg:
		switch m.state {
		case viewMenu:
			switch msg.String() {
			case "ctrl+c", "q":
				m.quitting = true
				return m, tea.Quit
			case "up", "k":
				if m.cursor > 0 {
					m.cursor--
				}
			case "down", "j":
				if m.cursor < len(m.choices)-1 {
					m.cursor++
				}
			case "enter":
				switch m.cursor {
				case 0:
					if m.adbErr != nil {
						m.state = viewResult
						m.result = doneMsg{title: "adb missing", err: m.adbErr}
						return m, nil
					}
					m.devices, _ = listADBDevices(m.adbPath)
					if len(m.devices) == 0 {
						m.state = viewIPInput
						m.ipInput = ""
						return m, nil
					}
					m.cursor = 0
					m.state = viewDevices
				case 1:
					if m.adbErr != nil {
						m.state = viewResult
						m.result = doneMsg{title: "adb missing", err: m.adbErr}
						return m, nil
					}
					m.state = viewIPInput
					m.ipInput = ""
				case 2:
					lines := []string{}
					if m.adbErr != nil {
						lines = append(lines, "adb: NOT FOUND (brew install android-platform-tools)")
					} else {
						lines = append(lines, "adb: "+m.adbPath)
						m.devices, _ = listADBDevices(m.adbPath)
						if len(m.devices) == 0 {
							lines = append(lines, "Devices: none connected yet")
						} else {
							for _, d := range m.devices {
								lines = append(lines, fmt.Sprintf("Device: %s (%s)", d.Serial, d.State))
							}
						}
					}
					m.state = viewResult
					m.result = doneMsg{title: "Diagnostics", lines: lines}
				case 3:
					m.quitting = true
					return m, tea.Quit
				}
			}

		case viewDevices:
			switch msg.String() {
			case "ctrl+c", "q":
				m.quitting = true
				return m, tea.Quit
			case "esc", "backspace":
				m.state = viewMenu
				m.cursor = 0
			case "up", "k":
				if m.cursor > 0 {
					m.cursor--
				}
			case "down", "j":
				if m.cursor < len(m.devices)-1 {
					m.cursor++
				}
			case "enter":
				if len(m.devices) > 0 {
					target := m.devices[m.cursor].Serial
					m.state = viewWorking
					m.status = fmt.Sprintf("Installing FreeYourTV on %s...", target)
					return m, runInstallCmd(m.adbPath, target)
				}
			}

		case viewIPInput:
			switch msg.String() {
			case "ctrl+c":
				m.quitting = true
				return m, tea.Quit
			case "esc":
				m.state = viewMenu
				m.cursor = 0
			case "backspace":
				if len(m.ipInput) > 0 {
					m.ipInput = m.ipInput[:len(m.ipInput)-1]
				}
			case "enter":
				addr := strings.TrimSpace(m.ipInput)
				if addr != "" {
					m.state = viewWorking
					m.status = fmt.Sprintf("Connecting to %s...", addr)
					return m, runConnectCmd(m.adbPath, addr)
				}
			default:
				if len(msg.Runes) == 1 {
					m.ipInput += string(msg.Runes)
				}
			}

		case viewResult:
			switch msg.String() {
			case "ctrl+c", "q":
				m.quitting = true
				return m, tea.Quit
			case "enter", "esc", " ":
				m.state = viewMenu
				m.cursor = 0
			}
		}
	}
	return m, nil
}

func (m model) View() string {
	if m.quitting {
		return ""
	}
	header := headerBoxStyle.Render(
		titleStyle.Render("FreeYourTV") + "  " + badgeStyle.Render("CLI") + "\n" +
			subtitleStyle.Render("Android TV / Google TV / Fire TV  ·  No AI required"),
	)

	var body string
	switch m.state {
	case viewMenu:
		var b strings.Builder
		for i, c := range m.choices {
			if m.cursor == i {
				b.WriteString(selectedItemStyle.Render("> " + c))
			} else {
				b.WriteString(menuItemStyle.Render("  " + c))
			}
			b.WriteString("\n")
		}
		body = panelStyle.Render(strings.TrimRight(b.String(), "\n")) +
			"\n" + hintStyle.Render("↑/↓ move  ·  enter select  ·  q quit")

	case viewDevices:
		var b strings.Builder
		b.WriteString(titleStyle.Render("Select a connected TV:") + "\n\n")
		for i, d := range m.devices {
			label := fmt.Sprintf("%s  (%s)", d.Serial, d.State)
			if m.cursor == i {
				b.WriteString(selectedItemStyle.Render("> " + label))
			} else {
				b.WriteString(menuItemStyle.Render("  " + label))
			}
			b.WriteString("\n")
		}
		body = panelStyle.Render(strings.TrimRight(b.String(), "\n")) +
			"\n" + hintStyle.Render("↑/↓ move  ·  enter install & launch  ·  esc back")

	case viewIPInput:
		body = panelStyle.Render(
			titleStyle.Render("Enter TV IP address (port :5555 added automatically):") + "\n\n" +
				subtitleStyle.Render("› ") + m.ipInput + "▌",
		) + "\n" + hintStyle.Render("enter connect  ·  esc back")

	case viewWorking:
		body = panelStyle.Render(subtitleStyle.Render("● ") + m.status)

	case viewResult:
		var b strings.Builder
		if m.result.err != nil {
			b.WriteString(errStyle.Render("✗ "+m.result.title) + "\n")
			b.WriteString(m.result.err.Error() + "\n")
		} else {
			b.WriteString(okStyle.Render("✓ "+m.result.title) + "\n")
		}
		for _, line := range m.result.lines {
			b.WriteString("  " + line + "\n")
		}
		body = panelStyle.Render(strings.TrimRight(b.String(), "\n")) +
			"\n" + hintStyle.Render("enter back to menu  ·  q quit")
	}

	return "\n" + header + "\n" + body + "\n"
}
