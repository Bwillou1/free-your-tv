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

	if len(os.Args) > 1 {
		switch os.Args[1] {
		case "--version", "-v":
			fmt.Printf("freeyourtv %s\n", version)
			return
		case "--check":
			adb, err := findADB()
			if err != nil {
				logger.Warn("adb missing", "hint", "brew install android-platform-tools")
				os.Exit(1)
			}
			logger.Info("adb found", "path", adb)
			devs, _ := listADBDevices(adb)
			for _, d := range devs {
				logger.Info("device", "serial", d.Serial, "state", d.State)
			}
			return
		}
	}

	p := tea.NewProgram(initialModel(logger))
	if _, err := p.Run(); err != nil {
		logger.Fatal("TUI failed", "err", err)
	}
}
