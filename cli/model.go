package main

import (
	"fmt"
	"os"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
	"github.com/charmbracelet/log"
)

type viewState int

const (
	viewMenu viewState = iota
	viewDevices
	viewIPInput
	viewPairAddrInput
	viewPairCodeInput
	viewWorking
	viewResult
	viewLogs
)

type tickMsg time.Time

type remoteStatusMsg struct {
	status remoteStatus
}

type doneMsg struct {
	title string
	lines []string
	err   error
}

type model struct {
	locale      Locale
	cursor      int
	state       viewState
	adbPath     string
	adbErr      error
	devices     []adbDevice
	remote      remoteStatus
	remoteReady bool
	ipInput     string
	pairAddr    string
	pairCode    string
	workingMsg  string
	frame       int
	result      doneMsg
	logs        []string
	logger      *log.Logger
	quitting    bool
}

func (m *model) addLog(entry string) {
	ts := time.Now().Format("15:04:05")
	m.logs = append(m.logs, fmt.Sprintf("[%s] %s", ts, entry))
	if len(m.logs) > 20 {
		m.logs = m.logs[len(m.logs)-20:]
	}
}

func initialModel(logger *log.Logger, locale Locale) model {
	adb, err := findADB()
	var devs []adbDevice
	if err == nil {
		devs, _ = listADBDevices(adb)
	}
	return model{
		locale:  locale,
		state:   viewMenu,
		adbPath: adb,
		adbErr:  err,
		devices: devs,
		logs:    []string{fmt.Sprintf("[%s] FreeYourTV CLI v%s started (%d device(s))", time.Now().Format("15:04:05"), version, len(devs))},
		logger:  logger,
	}
}

func tickCmd() tea.Cmd {
	return tea.Tick(90*time.Millisecond, func(t time.Time) tea.Msg {
		return tickMsg(t)
	})
}

func fetchRemoteCmd(locale Locale) tea.Cmd {
	return func() tea.Msg {
		return remoteStatusMsg{status: fetchRemoteStatus(locale)}
	}
}

func (m model) Init() tea.Cmd {
	return tea.Batch(tickCmd(), fetchRemoteCmd(m.locale))
}

func (m model) menuItems() []string {
	s := getStrings(m.locale)
	return []string{
		s.MenuInstall,
		s.MenuConnect,
		s.MenuPair,
		s.MenuRemoteCheck,
		s.MenuLanguage,
		s.MenuDiag,
		s.MenuLogs,
		s.MenuQuit,
	}
}

func runInstallCmd(adb, serial string, s Strings) tea.Cmd {
	return func() tea.Msg {
		lines := []string{}
		apkPath := hasLocalAPK()
		cleanup := false
		if apkPath == "" {
			url, err := fetchLatestAPKURL()
			if err != nil {
				return doneMsg{title: s.ErrTitle, err: err}
			}
			tmp, err := os.CreateTemp("", "freeyourtv-*.apk")
			if err != nil {
				return doneMsg{title: s.ErrTitle, err: err}
			}
			apkPath = tmp.Name()
			tmp.Close()
			cleanup = true
			hash, err := downloadVerifiedFile(url, apkPath)
			if err != nil {
				os.Remove(apkPath)
				return doneMsg{title: s.ErrTitle, err: err}
			}
			lines = append(lines, "APK: "+url)
			lines = append(lines, "SHA-256: "+hash)
		} else {
			lines = append(lines, "APK: "+apkPath)
			if hash, err := sha256File(apkPath); err == nil {
				lines = append(lines, "SHA-256: "+hash)
			}
		}
		if cleanup {
			defer os.Remove(apkPath)
		}
		if err := installAndLaunchAPK(adb, serial, apkPath); err != nil {
			return doneMsg{title: s.ErrTitle, lines: lines, err: err}
		}
		lines = append(lines, fmt.Sprintf("%s -> %s", androidPkg, serial))
		return doneMsg{title: s.DoneTitle, lines: lines}
	}
}

func runConnectCmd(adb, ip string, s Strings) tea.Cmd {
	return func() tea.Msg {
		out, err := connectADB(adb, ip)
		if err != nil {
			return doneMsg{title: s.ErrTitle, lines: []string{out}, err: err}
		}
		return doneMsg{title: s.DoneTitle, lines: []string{out}}
	}
}

func runPairCmd(adb, addr, code string, s Strings) tea.Cmd {
	return func() tea.Msg {
		out, err := pairADB(adb, addr, code)
		if err != nil {
			return doneMsg{title: s.ErrTitle, lines: []string{out}, err: err}
		}
		return doneMsg{title: s.DoneTitle, lines: []string{out}}
	}
}

func (m model) buildRemoteReport() doneMsg {
	s := getStrings(m.locale)
	if !m.remote.Online {
		return doneMsg{
			title: s.RemoteTitle,
			err:   fmt.Errorf("could not reach %s", remoteConfigURL),
		}
	}
	lines := []string{
		fmt.Sprintf("%s: v%s", s.CurrentVersion, version),
		fmt.Sprintf("%s: v%s", s.LatestVersion, m.remote.LatestVersion),
		fmt.Sprintf("%s: %s", s.ReleaseLabel, m.remote.ReleaseURL),
		fmt.Sprintf("%s: %v", s.BlocklistLabel, m.remote.BlocklistOK),
	}
	if m.remote.Reason != "" {
		lines = append(lines, fmt.Sprintf("%s: %s", s.ReasonLabel, m.remote.Reason))
	}
	return doneMsg{title: s.RemoteTitle, lines: lines}
}

func (m model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	s := getStrings(m.locale)
	switch msg := msg.(type) {
	case tickMsg:
		m.frame++
		return m, tickCmd()

	case remoteStatusMsg:
		m.remote = msg.status
		m.remoteReady = true
		m.addLog(fmt.Sprintf("config.json online=%v latest=v%s update=%v forced=%v blocklist=%v", msg.status.Online, msg.status.LatestVersion, msg.status.HasUpdate, msg.status.Forced, msg.status.BlocklistOK))
		if m.state == viewWorking && m.workingMsg == s.WorkingRemote {
			m.state = viewResult
			m.result = m.buildRemoteReport()
		}
		return m, nil

	case doneMsg:
		m.state = viewResult
		m.result = msg
		if m.adbErr == nil {
			m.devices, _ = listADBDevices(m.adbPath)
		}
		if msg.err != nil {
			m.addLog("ERROR: " + msg.title + " - " + msg.err.Error())
			m.logger.Error(msg.title, "err", msg.err)
		} else {
			m.addLog("OK: " + msg.title)
			m.logger.Info(msg.title)
		}
		return m, nil

	case tea.KeyMsg:
		switch m.state {
		case viewMenu:
			choices := m.menuItems()
			switch msg.String() {
			case "ctrl+c", "q":
				m.quitting = true
				return m, tea.Quit
			case "l", "L":
				m.locale = nextLocale(m.locale)
				return m, fetchRemoteCmd(m.locale)
			case "r", "R":
				m.remoteReady = false
				if m.adbErr == nil {
					m.devices, _ = listADBDevices(m.adbPath)
				}
				return m, fetchRemoteCmd(m.locale)
			case "up", "k":
				if m.cursor > 0 {
					m.cursor--
				}
			case "down", "j":
				if m.cursor < len(choices)-1 {
					m.cursor++
				}
			case "enter":
				switch m.cursor {
				case 0: // Install / Update
					if m.adbErr != nil {
						m.state = viewResult
						m.result = doneMsg{title: s.ErrTitle, err: m.adbErr}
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
				case 1: // Connect IP
					if m.adbErr != nil {
						m.state = viewResult
						m.result = doneMsg{title: s.ErrTitle, err: m.adbErr}
						return m, nil
					}
					m.state = viewIPInput
					m.ipInput = ""
				case 2: // Wireless Pair
					if m.adbErr != nil {
						m.state = viewResult
						m.result = doneMsg{title: s.ErrTitle, err: m.adbErr}
						return m, nil
					}
					m.state = viewPairAddrInput
					m.pairAddr = ""
					m.pairCode = ""
				case 3: // Remote check
					m.state = viewWorking
					m.workingMsg = s.WorkingRemote
					return m, fetchRemoteCmd(m.locale)
				case 4: // Switch language
					m.locale = nextLocale(m.locale)
					return m, fetchRemoteCmd(m.locale)
				case 5: // Diagnostics
					lines := []string{}
					if m.adbErr != nil {
						lines = append(lines, s.ADBMissing)
					} else {
						lines = append(lines, s.ADBFound+": "+m.adbPath)
						m.devices, _ = listADBDevices(m.adbPath)
						if len(m.devices) == 0 {
							lines = append(lines, s.NoDevices)
						} else {
							for _, d := range m.devices {
								lines = append(lines, fmt.Sprintf("%s (%s)", d.Serial, d.State))
							}
						}
					}
					m.state = viewResult
					m.result = doneMsg{title: s.DiagTitle, lines: lines}
				case 6: // Live logs
					m.state = viewLogs
				case 7: // Quit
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
					m.workingMsg = fmt.Sprintf(s.WorkingInstall, target)
					return m, runInstallCmd(m.adbPath, target, s)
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
					m.workingMsg = fmt.Sprintf(s.WorkingConnect, addr)
					return m, runConnectCmd(m.adbPath, addr, s)
				}
			default:
				if len(msg.Runes) == 1 {
					m.ipInput += string(msg.Runes)
				}
			}

		case viewPairAddrInput:
			switch msg.String() {
			case "ctrl+c":
				m.quitting = true
				return m, tea.Quit
			case "esc":
				m.state = viewMenu
				m.cursor = 0
			case "backspace":
				if len(m.pairAddr) > 0 {
					m.pairAddr = m.pairAddr[:len(m.pairAddr)-1]
				}
			case "enter":
				if strings.TrimSpace(m.pairAddr) != "" {
					m.state = viewPairCodeInput
				}
			default:
				if len(msg.Runes) == 1 {
					m.pairAddr += string(msg.Runes)
				}
			}

		case viewPairCodeInput:
			switch msg.String() {
			case "ctrl+c":
				m.quitting = true
				return m, tea.Quit
			case "esc":
				m.state = viewPairAddrInput
			case "backspace":
				if len(m.pairCode) > 0 {
					m.pairCode = m.pairCode[:len(m.pairCode)-1]
				}
			case "enter":
				if strings.TrimSpace(m.pairCode) != "" {
					m.state = viewWorking
					m.workingMsg = fmt.Sprintf(s.WorkingPair, strings.TrimSpace(m.pairAddr))
					return m, runPairCmd(m.adbPath, strings.TrimSpace(m.pairAddr), strings.TrimSpace(m.pairCode), s)
				}
			default:
				if len(msg.Runes) == 1 {
					m.pairCode += string(msg.Runes)
				}
			}

		case viewResult, viewLogs:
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

func (m model) renderDashboardCards(s Strings) string {
	cfgVal := warnStyle.Render(s.StatusChecking)
	if m.remoteReady {
		if m.remote.Online {
			cfgVal = okStyle.Render(s.StatusOnline)
		} else {
			cfgVal = errStyle.Render(s.StatusOffline)
		}
	}

	verVal := subtitleStyle.Render("v" + version)
	if m.remoteReady && m.remote.Online {
		if m.remote.Forced {
			verVal = errStyle.Render(s.StatusForced)
		} else if m.remote.HasUpdate {
			verVal = warnStyle.Render("v" + m.remote.LatestVersion)
		} else {
			verVal = okStyle.Render(s.StatusUpToDate)
		}
	}

	devVal := warnStyle.Render("0")
	if len(m.devices) > 0 {
		devVal = okStyle.Render(fmt.Sprintf("%d TV", len(m.devices)))
	}

	adbVal := errStyle.Render(s.StatusMissing)
	if m.adbErr == nil {
		adbVal = okStyle.Render(s.StatusReady)
	}

	c1 := cardStyle.Render(cardLabelStyle.Render(s.CardConfig) + "\n" + cfgVal)
	c2 := cardStyle.Render(cardLabelStyle.Render(s.CardVersion) + "\n" + verVal)
	c3 := cardStyle.Render(cardLabelStyle.Render(s.CardDevices) + "\n" + devVal)
	c4 := cardStyle.Render(cardLabelStyle.Render(s.CardADB) + "\n" + adbVal)
	return lipgloss.JoinHorizontal(lipgloss.Top, c1, " ", c2, " ", c3, " ", c4)
}

func (m model) View() string {
	if m.quitting {
		return ""
	}
	s := getStrings(m.locale)
	spin := spinnerFrames[m.frame%len(spinnerFrames)]
	langBadge := badgeCyanStyle.Render(strings.ToUpper(string(m.locale)))
	verBadge := badgeLiveStyle.Render("v" + version)

	header := headerBoxStyle.Render(
		titleStyle.Render("FreeYourTV") + "  " + verBadge + "  " + langBadge + "\n" +
			subtitleStyle.Render(s.Tagline),
	)

	cards := m.renderDashboardCards(s)

	banner := ""
	if m.remoteReady && m.remote.Online && m.remote.HasUpdate {
		badge := badgeWarnStyle.Render(s.UpdateBanner)
		box := updateBannerStyle
		if m.remote.Forced {
			badge = badgeDangerStyle.Render(s.UpdateForced)
			box = forcedBannerStyle
		}
		line := badge + "  " + titleStyle.Render(fmt.Sprintf("v%s  ->  v%s", version, m.remote.LatestVersion))
		if m.remote.Reason != "" {
			line += "\n" + hintStyle.Render(m.remote.Reason)
		}
		banner = "\n" + box.Render(line)
	}

	var body string
	switch m.state {
	case viewMenu:
		var b strings.Builder
		for i, c := range m.menuItems() {
			if m.cursor == i {
				b.WriteString(selectedItemStyle.Render("▸ " + c))
			} else {
				b.WriteString(menuItemStyle.Render("  " + c))
			}
			b.WriteString("\n")
		}
		body = panelStyle.Render(strings.TrimRight(b.String(), "\n")) +
			"\n" + hintStyle.Render(s.HintMenu)

	case viewDevices:
		var b strings.Builder
		b.WriteString(titleStyle.Render(s.SelectTV) + "\n\n")
		for i, d := range m.devices {
			label := fmt.Sprintf("%s  (%s)", d.Serial, d.State)
			if m.cursor == i {
				b.WriteString(selectedItemStyle.Render("▸ " + label))
			} else {
				b.WriteString(menuItemStyle.Render("  " + label))
			}
			b.WriteString("\n")
		}
		body = panelStyle.Render(strings.TrimRight(b.String(), "\n")) +
			"\n" + hintStyle.Render(s.HintDevices)

	case viewIPInput:
		body = panelStyle.Render(
			titleStyle.Render(s.EnterIP) + "\n\n" +
				subtitleStyle.Render("› ") + m.ipInput + "▌",
		) + "\n" + hintStyle.Render(s.HintInput)

	case viewPairAddrInput:
		body = panelStyle.Render(
			titleStyle.Render(s.EnterPairAddr) + "\n\n" +
				subtitleStyle.Render("› ") + m.pairAddr + "▌",
		) + "\n" + hintStyle.Render(s.HintInput)

	case viewPairCodeInput:
		body = panelStyle.Render(
			titleStyle.Render(s.EnterPairCode) + "\n\n" +
				subtitleStyle.Render("› ") + m.pairCode + "▌",
		) + "\n" + hintStyle.Render(s.HintInput)

	case viewWorking:
		body = panelStyle.Render(
			subtitleStyle.Render(spin+" ") + titleStyle.Render(m.workingMsg) + "\n\n" +
				renderProgressBar(m.frame, 44),
		)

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
			"\n" + hintStyle.Render(s.HintResult)

	case viewLogs:
		var b strings.Builder
		b.WriteString(titleStyle.Render(s.LogsTitle) + "\n\n")
		if len(m.logs) == 0 {
			b.WriteString(hintStyle.Render(s.LogsEmpty))
		} else {
			for _, line := range m.logs {
				b.WriteString(subtitleStyle.Render("│ ") + line + "\n")
			}
		}
		body = panelStyle.Render(strings.TrimRight(b.String(), "\n")) +
			"\n" + hintStyle.Render(s.HintResult)
	}

	return "\n" + header + "\n" + cards + banner + "\n" + body + "\n"
}
