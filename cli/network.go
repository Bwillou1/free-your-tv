package main

import (
	"crypto/tls"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

type discoveredTV struct {
	IP     string
	Brand  string
	Detail string
	Port   int
}

// scanLocalTVs discovers Roku (SSDP) and probes common Smart TV ports across the
// local /24 subnet using pure Go stdlib networking (zero external dependencies).
func scanLocalTVs(timeout time.Duration) []discoveredTV {
	var mu sync.Mutex
	seen := make(map[string]discoveredTV)
	add := func(tv discoveredTV) {
		mu.Lock()
		key := fmt.Sprintf("%s:%d", tv.IP, tv.Port)
		if _, exists := seen[key]; !exists {
			seen[key] = tv
		}
		mu.Unlock()
	}

	var wg sync.WaitGroup

	// 1. SSDP multicast discovery for Roku players
	wg.Add(1)
	go func() {
		defer wg.Done()
		addr, err := net.ResolveUDPAddr("udp4", "239.255.255.250:1900")
		if err != nil {
			return
		}
		conn, err := net.ListenUDP("udp4", nil)
		if err != nil {
			return
		}
		defer conn.Close()
		_ = conn.SetDeadline(time.Now().Add(timeout))
		query := "M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: roku:ecp\r\n\r\n"
		_, _ = conn.WriteToUDP([]byte(query), addr)

		buf := make([]byte, 2048)
		for {
			n, remote, err := conn.ReadFromUDP(buf)
			if err != nil {
				break
			}
			resp := string(buf[:n])
			if strings.Contains(strings.ToLower(resp), "roku") {
				add(discoveredTV{
					IP:     remote.IP.String(),
					Brand:  "Roku",
					Detail: "ECP API ready",
					Port:   8060,
				})
			}
		}
	}()

	// 2. Fast TCP probe on local /24 subnet(s) for Android TV, Samsung Tizen, and LG webOS
	prefixes := localIPv4Prefixes()
	tvPorts := []struct {
		port   int
		brand  string
		detail string
	}{
		{5555, "Android TV / Fire TV", "ADB TCP"},
		{8008, "Google TV / Cast", "Cast API"},
		{8001, "Samsung Tizen", "Smart TV API"},
		{26101, "Samsung Tizen", "SDB Dev Mode"},
		{8060, "Roku", "ECP API"},
		{3000, "LG webOS", "SSAP API"},
	}

	sem := make(chan struct{}, 64)
	for _, prefix := range prefixes {
		for host := 1; host <= 254; host++ {
			ip := fmt.Sprintf("%s.%d", prefix, host)
			for _, tp := range tvPorts {
				wg.Add(1)
				go func(targetIP string, port int, brand, detail string) {
					defer wg.Done()
					sem <- struct{}{}
					defer func() { <-sem }()
					d := net.Dialer{Timeout: 350 * time.Millisecond}
					conn, err := d.Dial("tcp", fmt.Sprintf("%s:%d", targetIP, port))
					if err != nil {
						return
					}
					_ = conn.Close()
					add(discoveredTV{IP: targetIP, Brand: brand, Detail: detail, Port: port})
				}(ip, tp.port, tp.brand, tp.detail)
			}
		}
	}

	wg.Wait()

	out := make([]discoveredTV, 0, len(seen))
	for _, tv := range seen {
		out = append(out, enrichTV(tv))
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].IP != out[j].IP {
			return out[i].IP < out[j].IP
		}
		return out[i].Port < out[j].Port
	})
	return out
}

func localIPv4Prefixes() []string {
	ifaces, err := net.Interfaces()
	if err != nil {
		return nil
	}
	seen := map[string]bool{}
	var prefixes []string
	for _, iface := range ifaces {
		if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagLoopback != 0 {
			continue
		}
		name := strings.ToLower(iface.Name)
		// Skip VPN / tunnel / virtual bridge interfaces so we scan the real LAN.
		if strings.HasPrefix(name, "utun") || strings.HasPrefix(name, "tun") ||
			strings.HasPrefix(name, "tap") || strings.HasPrefix(name, "wg") ||
			strings.HasPrefix(name, "ppp") || strings.HasPrefix(name, "bridge") ||
			strings.HasPrefix(name, "awdl") || strings.HasPrefix(name, "llw") {
			continue
		}
		addrs, err := iface.Addrs()
		if err != nil {
			continue
		}
		for _, a := range addrs {
			var ip net.IP
			switch v := a.(type) {
			case *net.IPNet:
				ip = v.IP
			case *net.IPAddr:
				ip = v.IP
			}
			ip4 := ip.To4()
			if ip4 == nil || ip4.IsLoopback() {
				continue
			}
			// Only scan private RFC1918 networks
			if ip4[0] == 192 && ip4[1] == 168 || ip4[0] == 10 || (ip4[0] == 172 && ip4[1] >= 16 && ip4[1] <= 31) {
				p := fmt.Sprintf("%d.%d.%d", ip4[0], ip4[1], ip4[2])
				if !seen[p] {
					seen[p] = true
					prefixes = append(prefixes, p)
				}
			}
		}
	}
	return prefixes
}

type certCheck struct {
	Host   string
	OK     bool
	Issuer string
	Expiry time.Time
	Days   int
	Err    string
}

func checkTLSCert(host string) certCheck {
	res := certCheck{Host: host}
	d := net.Dialer{Timeout: 6 * time.Second}
	conn, err := tls.DialWithDialer(&d, "tcp", host+":443", &tls.Config{ServerName: host})
	if err != nil {
		res.Err = err.Error()
		return res
	}
	defer conn.Close()
	certs := conn.ConnectionState().PeerCertificates
	if len(certs) == 0 {
		res.Err = "no peer certificate returned"
		return res
	}
	leaf := certs[0]
	res.OK = true
	res.Issuer = leaf.Issuer.CommonName
	res.Expiry = leaf.NotAfter
	res.Days = int(time.Until(leaf.NotAfter).Hours() / 24)
	return res
}

func findLocalSamsungCerts() []string {
	home, err := os.UserHomeDir()
	if err != nil {
		return nil
	}
	base := filepath.Join(home, "SamsungCertificate")
	entries, err := os.ReadDir(base)
	if err != nil {
		return nil
	}
	var profiles []string
	for _, e := range entries {
		if e.IsDir() {
			profiles = append(profiles, e.Name())
		}
	}
	sort.Strings(profiles)
	return profiles
}
