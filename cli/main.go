package main

import (
	"fmt"
	"os"
	"time"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/log"
)

var version = "1.0.1"

func main() {
	logger := log.NewWithOptions(os.Stderr, log.Options{
		Prefix:          "freeyourtv",
		TimeFormat:      time.Kitchen,
		ReportTimestamp: false,
	})

	locale := LocaleEN
	mode := "tui"

	args := os.Args[1:]
	for i := 0; i < len(args); i++ {
		switch args[i] {
		case "-fr", "--fr":
			locale = LocaleFR
		case "-en", "--en":
			locale = LocaleEN
		case "-es", "--es":
			locale = LocaleES
		case "-de", "--de":
			locale = LocaleDE
		case "--lang":
			if i+1 < len(args) {
				i++
				locale = parseLocale(args[i])
			}
		case "--version", "-v":
			mode = "version"
		case "--check":
			mode = "check"
		case "--status":
			mode = "status"
		}
	}

	switch mode {
	case "version":
		fmt.Printf("freeyourtv %s\n", version)
		return
	case "check":
		adb, err := findADB()
		if err != nil {
			logger.Warn("adb missing", "hint", "brew install android-platform-tools")
		} else {
			logger.Info("adb found", "path", adb)
			devs, _ := listADBDevices(adb)
			for _, d := range devs {
				logger.Info("device", "serial", d.Serial, "state", d.State)
			}
		}
		st := fetchRemoteStatus(locale)
		logger.Info("remote config", "online", st.Online, "latest", st.LatestVersion, "update", st.HasUpdate, "forced", st.Forced, "blocklist", st.BlocklistOK)
		return
	case "status":
		st := fetchRemoteStatus(locale)
		s := getStrings(locale)
		fmt.Printf("%s: v%s\n", s.CurrentVersion, version)
		fmt.Printf("%s: v%s (online=%v, update=%v, forced=%v)\n", s.LatestVersion, st.LatestVersion, st.Online, st.HasUpdate, st.Forced)
		fmt.Printf("%s: %s\n", s.ReleaseLabel, st.ReleaseURL)
		if st.Reason != "" {
			fmt.Printf("%s: %s\n", s.ReasonLabel, st.Reason)
		}
		return
	}

	p := tea.NewProgram(initialModel(logger, locale), tea.WithAltScreen())
	if _, err := p.Run(); err != nil {
		logger.Fatal("TUI failed", "err", err)
	}
}
