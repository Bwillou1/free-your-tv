package main

import (
	"encoding/json"
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"os/exec"
	"runtime"
	"strings"
	"time"
)

type rokuDeviceInfo struct {
	FriendlyName    string `xml:"friendly-device-name"`
	ModelName       string `xml:"model-name"`
	SoftwareVersion string `xml:"software-version"`
}

type samsungAPIInfo struct {
	Device struct {
		Name      string `json:"name"`
		ModelName string `json:"modelName"`
		OS        string `json:"OS"`
	} `json:"device"`
}

type castEurekaInfo struct {
	Name       string `json:"name"`
	ModelName  string `json:"model_name"`
	BuildVer   string `json:"cast_build_revision"`
}

// enrichTV queries the device's real local discovery endpoint to identify its
// exact friendly name, model, and firmware version.
func enrichTV(tv discoveredTV) discoveredTV {
	client := &http.Client{Timeout: 900 * time.Millisecond}
	switch tv.Port {
	case 8060:
		resp, err := client.Get(fmt.Sprintf("http://%s:8060/query/device-info", tv.IP))
		if err == nil {
			defer resp.Body.Close()
			if body, err := io.ReadAll(io.LimitReader(resp.Body, 8192)); err == nil {
				var info rokuDeviceInfo
				if xml.Unmarshal(body, &info) == nil && info.ModelName != "" {
					name := info.FriendlyName
					if name == "" {
						name = info.ModelName
					}
					tv.Detail = fmt.Sprintf("%s · %s (OS %s)", name, info.ModelName, info.SoftwareVersion)
				}
			}
		}
	case 8001:
		resp, err := client.Get(fmt.Sprintf("http://%s:8001/api/v2/", tv.IP))
		if err == nil {
			defer resp.Body.Close()
			var info samsungAPIInfo
			if json.NewDecoder(io.LimitReader(resp.Body, 8192)).Decode(&info) == nil && info.Device.ModelName != "" {
				name := info.Device.Name
				if name == "" {
					name = "Samsung TV"
				}
				tv.Detail = fmt.Sprintf("%s · %s (%s)", name, info.Device.ModelName, info.Device.OS)
			}
		}
	case 8008:
		resp, err := client.Get(fmt.Sprintf("http://%s:8008/setup/eureka_info", tv.IP))
		if err == nil {
			defer resp.Body.Close()
			var info castEurekaInfo
			if json.NewDecoder(io.LimitReader(resp.Body, 8192)).Decode(&info) == nil && info.Name != "" {
				tv.Brand = "Google TV / Cast"
				tv.Detail = fmt.Sprintf("%s · %s", info.Name, info.ModelName)
			}
		}
	}
	return tv
}

func openBrowser(url string) error {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.Command("open", url)
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	return cmd.Start()
}

func renderMarkdownGuide(brand string, ip string, locale Locale) string {
	b := strings.ToLower(brand)
	if ip == "" {
		ip = "<TV_IP>"
	}
	switch {
	case strings.Contains(b, "roku"):
		if locale == LocaleFR {
			return fmt.Sprintf(`# Guide rapide Roku (%s)

1. Sur la télécommande Roku : **Maison (3x) → Haut (2x) → Droite → Gauche → Droite → Gauche → Droite**.
2. Active **Developer Mode**, choisis un mot de passe (ex. 1234) et redémarre la TV.
3. Ouvre **http://%s/** dans ton navigateur (ou lance `+"`freeyourtv open %s`"+`).
4. Installe le `+"`.zip`"+` FreeYourTV via le script `+"`python3 scripts/install-roku.py --ip %s`"+`.`, ip, ip, ip, ip)
		}
		return fmt.Sprintf(`# Roku Quick Setup (%s)

1. On the Roku remote: **Home (3x) -> Up (2x) -> Right -> Left -> Right -> Left -> Right**.
2. Enable **Developer Mode**, set a password, and let the TV reboot.
3. Open **http://%s/** in your browser (or run `+"`freeyourtv open %s`"+`).
4. Install FreeYourTV using `+"`python3 scripts/install-roku.py --ip %s`"+`.`, ip, ip, ip, ip)

	case strings.Contains(b, "samsung") || strings.Contains(b, "tizen"):
		if locale == LocaleFR {
			return fmt.Sprintf(`# Guide rapide Samsung Tizen (%s)

1. Va dans **Apps**, puis tape **1 2 3 4 5** (ou appuie longuement sur OK sur le pavé numérique virtuel).
2. Active **Developer Mode**, entre l'IP de ton Mac/PC, puis redémarre la TV.
3. Connecte-toi via `+"`sdb connect %s:26101`"+`.
4. Signe le `+"`.wgt`"+` avec ton certificat gratuit Samsung (`+"`tizen package -t wgt -s <PROFIL>`"+`) et installe.`, ip, ip)
		}
		return fmt.Sprintf(`# Samsung Tizen Quick Setup (%s)

1. Open **Apps**, enter **1 2 3 4 5** on the remote.
2. Enable **Developer Mode**, enter your computer's LAN IP, and reboot the TV.
3. Connect with `+"`sdb connect %s:26101`"+`.
4. Sign the `+"`.wgt`"+` with your free Samsung cert (`+"`tizen package -t wgt -s <PROFILE>`"+`) and install.`, ip, ip)

	case strings.Contains(b, "android") || strings.Contains(b, "google") || strings.Contains(b, "fire"):
		if locale == LocaleFR {
			return fmt.Sprintf(`# Guide rapide Android TV / Google TV / Fire TV (%s)

1. Sur la TV : **Paramètres → Système → À propos**, clique **7x** sur *Numéro de build*.
2. Active **Débogage USB / sans fil** dans *Options pour les développeurs*.
3. Lance simplement : `+"`freeyourtv install %s`"+` (ou `+"`freeyourtv auto`"+`).
4. Pour voir les logs en direct : `+"`freeyourtv logs %s:5555`"+`.`, ip, ip, ip)
		}
		return fmt.Sprintf(`# Android TV / Google TV / Fire TV Quick Setup (%s)

1. On TV: **Settings -> System -> About**, click **Build** 7 times.
2. Enable **USB / Wireless debugging** in *Developer options*.
3. Run: `+"`freeyourtv install %s`"+` (or `+"`freeyourtv auto`"+`).
4. Stream live logs: `+"`freeyourtv logs %s:5555`"+`.`, ip, ip, ip)

	default:
		return fmt.Sprintf(`# FreeYourTV Web / Smart TV (%s)

1. Open **https://bwillou1.github.io/free-your-tv/app/** in your TV browser.
2. Use the remote D-Pad (arrows, OK, Back) to navigate live channels.
3. Run `+"`freeyourtv open`"+` to launch the Web player on this computer.`, ip)
	}
}
