package main

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const (
	remoteConfigURL = "https://bwillou1.github.io/free-your-tv/config.json"
	blocklistURL    = "https://bwillou1.github.io/free-your-tv/blocklist.json"
	defaultRelease  = "https://github.com/Bwillou1/free-your-tv/releases/latest"
)

type remoteStatus struct {
	Online        bool
	LatestVersion string
	MinVersion    string
	HasUpdate     bool
	Forced        bool
	ReleaseURL    string
	Reason        string
	BlocklistOK   bool
	CheckedAt     time.Time
	Err           error
}

type rawConfig struct {
	Enabled       bool   `json:"enabled"`
	Version       string `json:"version"`
	MinAppVersion string `json:"minAppVersion"`
	Update        struct {
		Enabled       *bool             `json:"enabled"`
		LatestVersion string            `json:"latestVersion"`
		MinVersion    string            `json:"minVersion"`
		Force         bool              `json:"force"`
		ReleaseURL    string            `json:"releaseUrl"`
		Reason        map[string]string `json:"reason"`
	} `json:"update"`
}

func parseVersionParts(raw string) []int {
	cleaned := strings.TrimPrefix(strings.ToLower(strings.TrimSpace(raw)), "v")
	if idx := strings.IndexByte(cleaned, '-'); idx >= 0 {
		cleaned = cleaned[:idx]
	}
	parts := strings.Split(cleaned, ".")
	out := make([]int, 0, len(parts))
	for _, p := range parts {
		n, err := strconv.Atoi(p)
		if err != nil || n < 0 {
			n = 0
		}
		out = append(out, n)
	}
	return out
}

func compareVersions(a, b string) int {
	pa := parseVersionParts(a)
	pb := parseVersionParts(b)
	n := len(pa)
	if len(pb) > n {
		n = len(pb)
	}
	for i := 0; i < n; i++ {
		av, bv := 0, 0
		if i < len(pa) {
			av = pa[i]
		}
		if i < len(pb) {
			bv = pb[i]
		}
		if av != bv {
			if av > bv {
				return 1
			}
			return -1
		}
	}
	return 0
}

func fetchRemoteStatus(locale Locale) remoteStatus {
	client := &http.Client{Timeout: 8 * time.Second}
	res := remoteStatus{
		LatestVersion: version,
		ReleaseURL:    defaultRelease,
		CheckedAt:     time.Now(),
	}

	req, err := http.NewRequest("GET", remoteConfigURL, nil)
	if err != nil {
		res.Err = err
		return res
	}
	req.Header.Set("Cache-Control", "no-store")
	req.Header.Set("Accept", "application/json")

	resp, err := client.Do(req)
	if err != nil {
		res.Err = err
		return res
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return res
	}

	var cfg rawConfig
	if err := json.NewDecoder(resp.Body).Decode(&cfg); err != nil {
		res.Err = err
		return res
	}

	res.Online = true
	latest := strings.TrimSpace(cfg.Update.LatestVersion)
	if latest == "" {
		latest = strings.TrimSpace(cfg.Version)
	}
	if latest != "" {
		res.LatestVersion = latest
	}
	minV := strings.TrimSpace(cfg.Update.MinVersion)
	if minV == "" {
		minV = strings.TrimSpace(cfg.MinAppVersion)
	}
	res.MinVersion = minV

	if strings.HasPrefix(cfg.Update.ReleaseURL, "https://") {
		res.ReleaseURL = strings.TrimSpace(cfg.Update.ReleaseURL)
	}
	if cfg.Update.Reason != nil {
		if txt := strings.TrimSpace(cfg.Update.Reason[string(locale)]); txt != "" {
			res.Reason = txt
		} else if txt := strings.TrimSpace(cfg.Update.Reason["en"]); txt != "" {
			res.Reason = txt
		} else if txt := strings.TrimSpace(cfg.Update.Reason["fr"]); txt != "" {
			res.Reason = txt
		}
	}

	enabled := cfg.Update.Enabled == nil || *cfg.Update.Enabled
	if enabled {
		hasNewer := compareVersions(res.LatestVersion, version) > 0
		belowMin := res.MinVersion != "" && compareVersions(version, res.MinVersion) < 0
		res.HasUpdate = hasNewer || belowMin
		res.Forced = belowMin || (hasNewer && cfg.Update.Force)
	}

	// Quick HEAD check for public blocklist availability
	bReq, bErr := http.NewRequest("HEAD", blocklistURL, nil)
	if bErr == nil {
		if bResp, err := client.Do(bReq); err == nil {
			res.BlocklistOK = bResp.StatusCode == http.StatusOK
			bResp.Body.Close()
		}
	}
	return res
}
