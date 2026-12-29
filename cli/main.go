package main

import (
	"fmt"
	"os"
	"os/exec"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/log"
)

var version = "1.0.3"

func printHelp(locale Locale) {
	header := headerBoxStyle.Render(
		titleStyle.Render("FreeYourTV") + "  " + badgeLiveStyle.Render("v"+version) + "  " + badgeCyanStyle.Render(strings.ToUpper(string(locale))) + "\n" +
			subtitleStyle.Render("Pure Go CLI  ·  Zero external mini-projects  ·  Zero AI required"),
	)
	fmt.Println("\n" + header)
	cmds := [][2]string{
		{"freeyourtv [-fr|-en|-es|-de]", "Interactive dashboard"},
		{"freeyourtv scan", "Scan LAN for TVs"},
		{"freeyourtv status", "Live config & update status"},
		{"freeyourtv update", "Check for CLI/app updates"},
		{"freeyourtv cert", "Inspect TLS & Samsung certs"},
		{"freeyourtv devices", "List connected ADB TVs"},
		{"freeyourtv connect <IP>", "Connect ADB (:5555)"},
		{"freeyourtv pair <IP:PORT> <CODE>", "Wireless ADB pairing"},
		{"freeyourtv install <IP|SERIAL>", "Download, install & launch"},
		{"freeyourtv launch <IP|SERIAL>", "Launch app on TV"},
		{"freeyourtv logs <IP|SERIAL>", "Stream live TV logcat"},
		{"freeyourtv check | doctor", "Full system diagnostic"},
		{"freeyourtv version", "Show CLI version"},
		{"freeyourtv help", "Show this help"},
	}
	var b strings.Builder
	for _, c := range cmds {
		b.WriteString(subtitleStyle.Render(fmt.Sprintf("  %-34s", c[0])) + " " + c[1] + "\n")
	}
	fmt.Println(panelStyle.Render(strings.TrimRight(b.String(), "\n")))
	fmt.Println(hintStyle.Render("  Add -fr, -en, -es, or -de to any command.  brew upgrade Bwillou1/tap/freeyourtv\n"))
}

func runCLI(mode string, pos []string, locale Locale, logger *log.Logger) {
	s := getStrings(locale)
	switch mode {
	case "help":
		printHelp(locale)

	case "version":
		fmt.Printf("freeyourtv %s\n", version)

	case "scan":
		fmt.Println(subtitleStyle.Render("Scanning local network (SSDP + TCP probe)..."))
		tvs := scanLocalTVs(2 * time.Second)
		if len(tvs) == 0 {
			logger.Warn("no smart TVs found on local network")
			return
		}
		var b strings.Builder
		for _, tv := range tvs {
			b.WriteString(okStyle.Render("● ") + titleStyle.Render(fmt.Sprintf("%-16s", tv.IP)) + "  " +
				subtitleStyle.Render(fmt.Sprintf("%-22s", tv.Brand)) + "  " +
				fmt.Sprintf(":%d (%s)\n", tv.Port, tv.Detail))
		}
		fmt.Println(panelStyle.Render(strings.TrimRight(b.String(), "\n")))

	case "cert":
		hosts := []string{"bwillou1.github.io", "github.com", "iptv-org.github.io"}
		var b strings.Builder
		for _, h := range hosts {
			res := checkTLSCert(h)
			if res.OK {
				b.WriteString(okStyle.Render("✓ ") + titleStyle.Render(fmt.Sprintf("%-22s", res.Host)) + "  " +
					fmt.Sprintf("issuer=%s  expires=%s (%d days)\n", res.Issuer, res.Expiry.Format("2006-01-02"), res.Days))
			} else {
				b.WriteString(errStyle.Render("✗ ") + titleStyle.Render(fmt.Sprintf("%-22s", res.Host)) + "  " + res.Err + "\n")
			}
		}
		profiles := findLocalSamsungCerts()
		if len(profiles) > 0 {
			b.WriteString("\n" + subtitleStyle.Render("Local Samsung certificate profile(s): ") + strings.Join(profiles, ", "))
		} else {
			b.WriteString("\n" + hintStyle.Render("No local ~/SamsungCertificate profiles found (only needed for Tizen signing)."))
		}
		fmt.Println(panelStyle.Render(strings.TrimRight(b.String(), "\n")))

	case "status":
		st := fetchRemoteStatus(locale)
		fmt.Printf("%s: v%s\n", s.CurrentVersion, version)
		fmt.Printf("%s: v%s (online=%v, update=%v, forced=%v, blocklist=%v)\n", s.LatestVersion, st.LatestVersion, st.Online, st.HasUpdate, st.Forced, st.BlocklistOK)
		fmt.Printf("%s: %s\n", s.ReleaseLabel, st.ReleaseURL)
		if st.Reason != "" {
			fmt.Printf("%s: %s\n", s.ReasonLabel, st.Reason)
		}

	case "update":
		st := fetchRemoteStatus(locale)
		if !st.Online {
			logger.Error("could not reach remote config", "url", remoteConfigURL)
			os.Exit(1)
		}
		if st.HasUpdate {
			fmt.Println(warnStyle.Render(fmt.Sprintf("Update available: v%s -> v%s (forced=%v)", version, st.LatestVersion, st.Forced)))
			if st.Reason != "" {
				fmt.Println("Reason:", st.Reason)
			}
			fmt.Println("Release:", st.ReleaseURL)
			fmt.Println("Upgrade CLI: brew update && brew upgrade Bwillou1/tap/freeyourtv")
		} else {
			fmt.Println(okStyle.Render(fmt.Sprintf("Up to date! (v%s)", version)))
		}

	case "devices":
		adb, err := findADB()
		if err != nil {
			logger.Fatal("adb missing", "err", err)
		}
		devs, err := listADBDevices(adb)
		if err != nil {
			logger.Fatal("failed to list devices", "err", err)
		}
		if len(devs) == 0 {
			logger.Warn("no connected ADB devices")
			return
		}
		for _, d := range devs {
			fmt.Printf("%s\t%s\t%s\n", d.Serial, d.State, d.Info)
		}

	case "connect":
		if len(pos) < 1 {
			logger.Fatal("usage: freeyourtv connect <IP>")
		}
		adb, err := findADB()
		if err != nil {
			logger.Fatal("adb missing", "err", err)
		}
		out, err := connectADB(adb, pos[0])
		if err != nil {
			logger.Fatal("connect failed", "out", out, "err", err)
		}
		logger.Info("connected", "out", out)

	case "pair":
		if len(pos) < 2 {
			logger.Fatal("usage: freeyourtv pair <IP:PORT> <CODE>")
		}
		adb, err := findADB()
		if err != nil {
			logger.Fatal("adb missing", "err", err)
		}
		out, err := pairADB(adb, pos[0], pos[1])
		if err != nil {
			logger.Fatal("pair failed", "out", out, "err", err)
		}
		logger.Info("paired", "out", out)

	case "install":
		if len(pos) < 1 {
			logger.Fatal("usage: freeyourtv install <IP|SERIAL>")
		}
		adb, err := findADB()
		if err != nil {
			logger.Fatal("adb missing", "err", err)
		}
		target := pos[0]
		if strings.Count(target, ".") == 3 && !strings.Contains(target, ":") {
			out, err := connectADB(adb, target)
			if err == nil {
				logger.Info("connected", "out", out)
				target += ":5555"
			}
		}
		apkPath := hasLocalAPK()
		cleanup := false
		if apkPath == "" {
			url, err := fetchLatestAPKURL()
			if err != nil {
				logger.Fatal("could not find APK URL", "err", err)
			}
			tmp, err := os.CreateTemp("", "freeyourtv-*.apk")
			if err != nil {
				logger.Fatal("temp file error", "err", err)
			}
			apkPath = tmp.Name()
			tmp.Close()
			cleanup = true
			logger.Info("downloading APK", "url", url)
			if err := downloadFile(url, apkPath); err != nil {
				os.Remove(apkPath)
				logger.Fatal("download failed", "err", err)
			}
		}
		if cleanup {
			defer os.Remove(apkPath)
		}
		if err := installAndLaunchAPK(adb, target, apkPath); err != nil {
			logger.Fatal("install failed", "err", err)
		}
		logger.Info("installed and launched", "target", target, "pkg", androidPkg)

	case "launch":
		if len(pos) < 1 {
			logger.Fatal("usage: freeyourtv launch <IP|SERIAL>")
		}
		adb, err := findADB()
		if err != nil {
			logger.Fatal("adb missing", "err", err)
		}
		cmd := exec.Command(adb, "-s", pos[0], "shell", "am", "start", "-n", androidPkg+"/"+androidActivity)
		cmd.Stdout = os.Stdout
		cmd.Stderr = os.Stderr
		if err := cmd.Run(); err != nil {
			logger.Fatal("launch failed", "err", err)
		}

	case "logs":
		if len(pos) < 1 {
			logger.Fatal("usage: freeyourtv logs <IP|SERIAL>")
		}
		adb, err := findADB()
		if err != nil {
			logger.Fatal("adb missing", "err", err)
		}
		logger.Info("streaming logcat (Ctrl+C to stop)", "target", pos[0])
		cmd := exec.Command(adb, "-s", pos[0], "logcat", "-v", "time", "chromium:I", "AndroidRuntime:E", "*:S")
		cmd.Stdout = os.Stdout
		cmd.Stderr = os.Stderr
		_ = cmd.Run()

	case "check", "doctor":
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
		cert := checkTLSCert("bwillou1.github.io")
		logger.Info("tls cert", "host", cert.Host, "ok", cert.OK, "daysLeft", cert.Days)
		profiles := findLocalSamsungCerts()
		logger.Info("samsung certs", "count", len(profiles))
	}
}

func main() {
	logger := log.NewWithOptions(os.Stderr, log.Options{
		Prefix:          "freeyourtv",
		TimeFormat:      time.Kitchen,
		ReportTimestamp: false,
	})

	locale := LocaleEN
	mode := "tui"
	var pos []string

	args := os.Args[1:]
	for i := 0; i < len(args); i++ {
		a := args[i]
		switch a {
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
		case "--version", "-v", "version":
			mode = "version"
		case "--help", "-h", "help":
			mode = "help"
		case "--check", "check", "doctor":
			mode = "check"
		case "--status", "status":
			mode = "status"
		case "scan", "update", "cert", "certs", "devices", "connect", "pair", "install", "launch", "logs":
			if a == "certs" {
				a = "cert"
			}
			mode = a
		default:
			pos = append(pos, a)
		}
	}

	if mode != "tui" {
		runCLI(mode, pos, locale, logger)
		return
	}

	p := tea.NewProgram(initialModel(logger, locale), tea.WithAltScreen())
	if _, err := p.Run(); err != nil {
		logger.Fatal("TUI failed", "err", err)
	}
}
