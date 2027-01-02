package main

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/log"
)

var version = "1.0.5"

func printJSON(v any) {
	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	_ = enc.Encode(v)
}

func printHelp(locale Locale) {
	header := headerBoxStyle.Render(
		titleStyle.Render("FreeYourTV") + "  " + badgeLiveStyle.Render("v"+version) + "  " + badgeCyanStyle.Render(strings.ToUpper(string(locale))) + "\n" +
			subtitleStyle.Render("Pure Go CLI  ·  Human & AI friendly  ·  Zero AI required"),
	)
	fmt.Println("\n" + header)
	cmds := [][2]string{
		{"freeyourtv [-fr|-en|-es|-de]", "Interactive full-screen dashboard"},
		{"freeyourtv auto [--yes]", "Discover TVs; confirm each ADB connect/install (or --yes)"},
		{"freeyourtv scan [--json]", "Scan LAN & fingerprint TVs (name, model, OS)"},
		{"freeyourtv guide <brand> [IP]", "Show Markdown setup guide (roku/tizen/android)"},
		{"freeyourtv open [IP|URL]", "Open TV dev page or FreeYourTV Web in browser"},
		{"freeyourtv status [--json]", "Live config.json, version, force & blocklist"},
		{"freeyourtv update [--json]", "Check for newer CLI/app version"},
		{"freeyourtv cert [--json]", "Inspect TLS certs & local Samsung cert profiles"},
		{"freeyourtv devices [--json]", "List connected ADB TVs"},
		{"freeyourtv connect <IP> [--yes]", "Connect ADB over Wi-Fi (:5555); asks first unless --yes"},
		{"freeyourtv pair <IP:PORT> <CODE>", "Wireless ADB pairing (Android 11+ / Google TV)"},
		{"freeyourtv install <IP|SERIAL> [--yes]", "Verify APK SHA-256, confirm, install (-r) & launch"},
		{"freeyourtv launch <IP|SERIAL>", "Launch FreeYourTV on TV"},
		{"freeyourtv logs <IP|SERIAL>", "Stream live TV logcat"},
		{"freeyourtv doctor [--json]", "Full system, LAN, TLS & remote diagnostic"},
		{"freeyourtv version", "Show CLI version"},
		{"freeyourtv help", "Show this help"},
	}
	var b strings.Builder
	for _, c := range cmds {
		b.WriteString(subtitleStyle.Render(fmt.Sprintf("  %-34s", c[0])) + " " + c[1] + "\n")
	}
	fmt.Println(panelStyle.Render(strings.TrimRight(b.String(), "\n")))
	fmt.Println(hintStyle.Render("  Add -fr/-en/-es/-de, --json or --yes.  brew upgrade Bwillou1/tap/freeyourtv\n"))
}

func runAutoMode(locale Locale, asJSON bool, logger *log.Logger) {
	st := fetchRemoteStatus(locale)
	cert := checkTLSCert("bwillou1.github.io")
	tvs := scanLocalTVs(2 * time.Second)
	adb, adbErr := findADB()

	installed := []string{}
	if adbErr == nil {
		// Connect to any newly discovered Android TV / Fire TV exposing :5555
		for _, tv := range tvs {
			if tv.Port == 5555 && confirmAction(fmt.Sprintf("Connect ADB to discovered TV %s?", tv.IP)) {
				_, _ = connectADB(adb, tv.IP)
			}
		}
		devs, _ := listADBDevices(adb)
		if len(devs) > 0 {
			apkPath := hasLocalAPK()
			apkHash := ""
			cleanup := false
			if apkPath == "" {
				if url, err := fetchLatestAPKURL(); err == nil {
					if tmp, err := os.CreateTemp("", "freeyourtv-*.apk"); err == nil {
						apkPath = tmp.Name()
						tmp.Close()
						if hash, err := downloadVerifiedFile(url, apkPath); err == nil {
							cleanup = true
							apkHash = hash
						} else {
							logger.Warn("APK verification failed; refusing to install", "err", err)
							os.Remove(apkPath)
							apkPath = ""
						}
					}
				}
			}
			if apkPath != "" {
				if apkHash == "" {
					if hash, err := sha256File(apkPath); err == nil {
						apkHash = hash
					}
				}
				for _, d := range devs {
					if d.State == "device" && confirmAction(fmt.Sprintf("Install FreeYourTV APK (SHA-256 %s) on %s?", apkHash, d.Serial)) {
						if err := installAndLaunchAPK(adb, d.Serial, apkPath); err == nil {
							installed = append(installed, d.Serial)
						}
					}
				}
				if cleanup {
					os.Remove(apkPath)
				}
			}
		}
	}

	if asJSON {
		printJSON(map[string]any{
			"version":      version,
			"remote":       st,
			"tlsCert":      cert,
			"discovered":   tvs,
			"adbFound":     adbErr == nil,
			"adbInstalled": installed,
		})
		return
	}

	fmt.Println(headerBoxStyle.Render(
		titleStyle.Render("FreeYourTV AUTO") + "  " + badgeLiveStyle.Render("v"+version) + "\n" +
			subtitleStyle.Render("Confirmed setup complete (zero AI used)"),
	))
	var b strings.Builder
	b.WriteString(okStyle.Render("✓ ") + fmt.Sprintf("Config online=%v  latest=v%s  update=%v  forced=%v\n", st.Online, st.LatestVersion, st.HasUpdate, st.Forced))
	b.WriteString(okStyle.Render("✓ ") + fmt.Sprintf("TLS %s valid (%d days left)\n", cert.Host, cert.Days))
	b.WriteString(okStyle.Render("✓ ") + fmt.Sprintf("Discovered %d smart TV endpoint(s) on LAN\n", len(tvs)))
	for _, tv := range tvs {
		b.WriteString(fmt.Sprintf("   • %-15s %-20s :%d (%s)\n", tv.IP, tv.Brand, tv.Port, tv.Detail))
	}
	if len(installed) > 0 {
		b.WriteString(okStyle.Render("✓ ") + "Installed & launched on: " + strings.Join(installed, ", "))
	} else {
		b.WriteString(warnStyle.Render("! ") + "No ADB Android TV installed (confirmation may have been declined; use freeyourtv connect <IP>)")
	}
	fmt.Println(panelStyle.Render(strings.TrimRight(b.String(), "\n")))
	if !asJSON {
		_ = logger
	}
}

func runCLI(mode string, pos []string, locale Locale, asJSON bool, logger *log.Logger) {
	s := getStrings(locale)
	switch mode {
	case "help":
		printHelp(locale)

	case "version":
		if asJSON {
			printJSON(map[string]string{"version": version})
		} else {
			fmt.Printf("freeyourtv %s\n", version)
		}

	case "auto":
		runAutoMode(locale, asJSON, logger)

	case "guide":
		brand := "web"
		ip := ""
		if len(pos) >= 1 {
			brand = pos[0]
		}
		if len(pos) >= 2 {
			ip = pos[1]
		}
		fmt.Println(panelStyle.Render(renderMarkdownGuide(brand, ip, locale)))

	case "open":
		target := "https://bwillou1.github.io/free-your-tv/app/"
		if len(pos) >= 1 {
			arg := pos[0]
			if strings.HasPrefix(arg, "http://") || strings.HasPrefix(arg, "https://") {
				target = arg
			} else {
				target = "http://" + arg + "/"
			}
		}
		if err := openBrowser(target); err != nil {
			logger.Fatal("failed to open browser", "url", target, "err", err)
		}
		logger.Info("opened in browser", "url", target)

	case "scan":
		if !asJSON {
			fmt.Println(subtitleStyle.Render("Scanning local network (SSDP + TCP probe, skipping VPN)..."))
		}
		tvs := scanLocalTVs(2 * time.Second)
		if asJSON {
			printJSON(tvs)
			return
		}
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
		results := make([]certCheck, 0, len(hosts))
		for _, h := range hosts {
			results = append(results, checkTLSCert(h))
		}
		profiles := findLocalSamsungCerts()
		if asJSON {
			printJSON(map[string]any{"tls": results, "samsungProfiles": profiles})
			return
		}
		var b strings.Builder
		for _, res := range results {
			if res.OK {
				b.WriteString(okStyle.Render("✓ ") + titleStyle.Render(fmt.Sprintf("%-22s", res.Host)) + "  " +
					fmt.Sprintf("issuer=%s  expires=%s (%d days)\n", res.Issuer, res.Expiry.Format("2006-01-02"), res.Days))
			} else {
				b.WriteString(errStyle.Render("✗ ") + titleStyle.Render(fmt.Sprintf("%-22s", res.Host)) + "  " + res.Err + "\n")
			}
		}
		if len(profiles) > 0 {
			b.WriteString("\n" + subtitleStyle.Render("Local Samsung certificate profile(s): ") + strings.Join(profiles, ", "))
		} else {
			b.WriteString("\n" + hintStyle.Render("No local ~/SamsungCertificate profiles found."))
		}
		fmt.Println(panelStyle.Render(strings.TrimRight(b.String(), "\n")))

	case "status":
		st := fetchRemoteStatus(locale)
		if asJSON {
			printJSON(st)
			return
		}
		fmt.Printf("%s: v%s\n", s.CurrentVersion, version)
		fmt.Printf("%s: v%s (online=%v, update=%v, forced=%v, blocklist=%v)\n", s.LatestVersion, st.LatestVersion, st.Online, st.HasUpdate, st.Forced, st.BlocklistOK)
		fmt.Printf("%s: %s\n", s.ReleaseLabel, st.ReleaseURL)
		if st.Reason != "" {
			fmt.Printf("%s: %s\n", s.ReasonLabel, st.Reason)
		}

	case "update":
		st := fetchRemoteStatus(locale)
		if asJSON {
			printJSON(st)
			return
		}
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
		if asJSON {
			printJSON(devs)
			return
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
		if !confirmAction(fmt.Sprintf("Connect ADB to %s?", pos[0])) {
			logger.Warn("connect cancelled")
			return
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
			if !confirmAction(fmt.Sprintf("Connect ADB to %s?", target)) {
				logger.Warn("connect cancelled; install aborted")
				return
			}
			out, err := connectADB(adb, target)
			if err == nil {
				logger.Info("connected", "out", out)
				target += ":5555"
			}
		}
		apkPath := hasLocalAPK()
		apkHash := ""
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
			hash, err := downloadVerifiedFile(url, apkPath)
			if err != nil {
				os.Remove(apkPath)
				logger.Fatal("download/verification failed", "err", err)
			}
			apkHash = hash
			logger.Info("APK verified", "sha256", apkHash)
		}
		if cleanup {
			defer os.Remove(apkPath)
		}
		if apkHash == "" {
			hash, err := sha256File(apkPath)
			if err != nil {
				logger.Fatal("could not hash local APK", "err", err)
			}
			apkHash = hash
		}
		if !confirmAction(fmt.Sprintf("Install APK %s (SHA-256 %s) on %s?", apkPath, apkHash, target)) {
			logger.Warn("install cancelled")
			return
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
		var devs []adbDevice
		if err == nil {
			devs, _ = listADBDevices(adb)
		}
		st := fetchRemoteStatus(locale)
		cert := checkTLSCert("bwillou1.github.io")
		profiles := findLocalSamsungCerts()
		if asJSON {
			printJSON(map[string]any{
				"version":         version,
				"adbFound":        err == nil,
				"adbPath":         adb,
				"devices":         devs,
				"remote":          st,
				"tlsCert":         cert,
				"samsungProfiles": profiles,
			})
			return
		}
		if err != nil {
			logger.Warn("adb missing", "hint", "brew install android-platform-tools")
		} else {
			logger.Info("adb found", "path", adb)
			for _, d := range devs {
				logger.Info("device", "serial", d.Serial, "state", d.State)
			}
		}
		logger.Info("remote config", "online", st.Online, "latest", st.LatestVersion, "update", st.HasUpdate, "forced", st.Forced, "blocklist", st.BlocklistOK)
		logger.Info("tls cert", "host", cert.Host, "ok", cert.OK, "daysLeft", cert.Days)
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
	asJSON := false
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
		case "--json":
			asJSON = true
		case "--yes", "-y":
			assumeYes = true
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
		case "auto", "scan", "guide", "open", "update", "cert", "certs", "devices", "connect", "pair", "install", "launch", "logs":
			if a == "certs" {
				a = "cert"
			}
			mode = a
		default:
			pos = append(pos, a)
		}
	}

	if mode != "tui" {
		runCLI(mode, pos, locale, asJSON, logger)
		return
	}

	p := tea.NewProgram(initialModel(logger, locale), tea.WithAltScreen())
	if _, err := p.Run(); err != nil {
		logger.Fatal("TUI failed", "err", err)
	}
}
