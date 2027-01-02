package main

import (
	"bufio"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"strings"
	"time"
)

const (
	androidPkg      = "io.github.bwillou1.freeyourtv"
	androidActivity = ".MainActivity"
	githubRepo      = "Bwillou1/free-your-tv"
)

// assumeYes is set by --yes/-y. Without it, direct CLI commands require an
// explicit interactive confirmation before ADB connect/install actions.
var assumeYes = false

var stdinReader = bufio.NewReader(os.Stdin)

func confirmAction(prompt string) bool {
	if assumeYes {
		return true
	}
	fmt.Fprintf(os.Stderr, "%s [y/N]: ", prompt)
	answer, err := stdinReader.ReadString('\n')
	if err != nil && strings.TrimSpace(answer) == "" {
		return false
	}
	answer = strings.ToLower(strings.TrimSpace(answer))
	return answer == "y" || answer == "yes"
}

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
	return "", fmt.Errorf("no Android APK asset found in the latest GitHub Release")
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

func sha256File(filePath string) (string, error) {
	f, err := os.Open(filePath)
	if err != nil {
		return "", err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return "", err
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

func fetchExpectedSHA256(downloadURL, filename string) (string, error) {
	parsed, err := url.Parse(downloadURL)
	if err != nil {
		return "", err
	}
	if parsed.Scheme != "https" || parsed.Host == "" {
		return "", fmt.Errorf("refusing non-HTTPS APK URL")
	}
	dir := path.Dir(parsed.Path)
	sumsURL := parsed.Scheme + "://" + parsed.Host + path.Join(dir, "SHA256SUMS.txt")
	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Get(sumsURL)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("HTTP %d fetching SHA256SUMS.txt", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return "", err
	}
	for _, line := range strings.Split(string(body), "\n") {
		fields := strings.Fields(strings.TrimSpace(line))
		if len(fields) >= 2 && fields[1] == filename && len(fields[0]) == 64 {
			if _, err := hex.DecodeString(fields[0]); err == nil {
				return strings.ToLower(fields[0]), nil
			}
		}
	}
	return "", fmt.Errorf("no SHA-256 entry for %s in SHA256SUMS.txt", filename)
}

// downloadVerifiedFile downloads url to dest and refuses to keep the file
// unless its SHA-256 matches the same release's SHA256SUMS.txt manifest.
func downloadVerifiedFile(downloadURL, dest string) (string, error) {
	parsed, err := url.Parse(downloadURL)
	if err != nil {
		return "", err
	}
	filename := path.Base(parsed.Path)
	if filename == "." || filename == "/" || filename == "" {
		return "", fmt.Errorf("could not determine APK filename from URL")
	}
	expected, err := fetchExpectedSHA256(downloadURL, filename)
	if err != nil {
		return "", err
	}
	if err := downloadFile(downloadURL, dest); err != nil {
		return "", err
	}
	actual, err := sha256File(dest)
	if err != nil {
		return "", err
	}
	if !strings.EqualFold(actual, expected) {
		os.Remove(dest)
		return "", fmt.Errorf("SHA-256 mismatch for %s (expected %s, got %s)", filename, expected, actual)
	}
	return actual, nil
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
