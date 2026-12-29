package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

const (
	androidPkg      = "io.github.bwillou1.freeyourtv"
	androidActivity = ".MainActivity"
	githubRepo      = "Bwillou1/free-your-tv"
)

type adbDevice struct {
	Serial string
	State  string
	Info   string
}

func findADB() (string, error) {
	if p, err := exec.LookPath("adb"); err == nil {
		return p, nil
	}
	home, _ := os.UserHomeDir()
	candidates := []string{
		filepath.Join(home, "Library/Android/sdk/platform-tools/adb"),
		filepath.Join(home, "Android/Sdk/platform-tools/adb"),
		"/opt/homebrew/bin/adb",
		"/usr/local/bin/adb",
	}
	for _, c := range candidates {
		if info, err := os.Stat(c); err == nil && !info.IsDir() {
			return c, nil
		}
	}
	return "", fmt.Errorf("adb not found (install with: brew install android-platform-tools)")
}

func listADBDevices(adb string) ([]adbDevice, error) {
	out, err := exec.Command(adb, "devices", "-l").Output()
	if err != nil {
		return nil, err
	}
	var devices []adbDevice
	for _, line := range strings.Split(string(out), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "List of devices") {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) >= 2 {
			info := ""
			if len(fields) > 2 {
				info = strings.Join(fields[2:], " ")
			}
			devices = append(devices, adbDevice{
				Serial: fields[0],
				State:  fields[1],
				Info:   info,
			})
		}
	}
	return devices, nil
}

func connectADB(adb, addr string) (string, error) {
	if !strings.Contains(addr, ":") {
		addr += ":5555"
	}
	out, err := exec.Command(adb, "connect", addr).CombinedOutput()
	return strings.TrimSpace(string(out)), err
}

func pairADB(adb, addr, code string) (string, error) {
	out, err := exec.Command(adb, "pair", addr, code).CombinedOutput()
	return strings.TrimSpace(string(out)), err
}

func fetchLatestAPKURL() (string, error) {
	client := &http.Client{Timeout: 15 * time.Second}
	req, err := http.NewRequest("GET", "https://api.github.com/repos/"+githubRepo+"/releases/latest", nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "freeyourtv-cli")
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	var payload struct {
		Assets []struct {
			Name string `json:"name"`
			URL  string `json:"browser_download_url"`
		} `json:"assets"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return "", err
	}
	for _, a := range payload.Assets {
		if strings.HasSuffix(a.Name, ".apk") && strings.Contains(strings.ToLower(a.Name), "android") {
			return a.URL, nil
		}
	}
	return "https://github.com/" + githubRepo + "/releases/latest/download/free-your-tv-android-tv-v1.0.1.apk", nil
}

func downloadFile(url, dest string) error {
	client := &http.Client{Timeout: 90 * time.Second}
	resp, err := client.Get(url)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("HTTP %d downloading APK", resp.StatusCode)
	}
	f, err := os.Create(dest)
	if err != nil {
		return err
	}
	defer f.Close()
	_, err = io.Copy(f, resp.Body)
	return err
}

func installAndLaunchAPK(adb, serial, apkPath string) error {
	cmd := exec.Command(adb, "-s", serial, "install", "-r", apkPath)
	if out, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("install failed: %s (%w)", strings.TrimSpace(string(out)), err)
	}
	launch := exec.Command(adb, "-s", serial, "shell", "am", "start", "-n", androidPkg+"/"+androidActivity)
	if out, err := launch.CombinedOutput(); err != nil {
		return fmt.Errorf("launch failed: %s (%w)", strings.TrimSpace(string(out)), err)
	}
	return nil
}

func hasLocalAPK() string {
	candidates := []string{
		"dist-android/FreeYourTV.apk",
		"../dist-android/FreeYourTV.apk",
	}
	for _, c := range candidates {
		if info, err := os.Stat(c); err == nil && !info.IsDir() {
			return c
		}
	}
	return ""
}
