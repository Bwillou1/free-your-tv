package main

import (
	"strings"

	"github.com/charmbracelet/lipgloss"
)

// FreeYourTV custom palette (obsidian + electric sky cyan + live emerald).
var (
	colorBg      = lipgloss.Color("#0B0F17")
	colorSurface = lipgloss.Color("#111827")
	colorCard    = lipgloss.Color("#131C2B")
	colorBorder  = lipgloss.Color("#243247")
	colorAccent  = lipgloss.Color("#38BDF8")
	colorLive    = lipgloss.Color("#22C55E")
	colorText    = lipgloss.Color("#F4F4F5")
	colorMuted   = lipgloss.Color("#94A3B8")
	colorWarn    = lipgloss.Color("#F59E0B")
	colorDanger  = lipgloss.Color("#EF4444")

	headerBoxStyle = lipgloss.NewStyle().
			Border(lipgloss.DoubleBorder()).
			BorderForeground(colorAccent).
			Background(colorSurface).
			Padding(1, 3).
			Width(76)

	cardStyle = lipgloss.NewStyle().
			Border(lipgloss.RoundedBorder()).
			BorderForeground(colorBorder).
			Background(colorCard).
			Padding(0, 1).
			Width(18)

	cardLabelStyle = lipgloss.NewStyle().
			Foreground(colorMuted).
			Bold(true)

	updateBannerStyle = lipgloss.NewStyle().
				Border(lipgloss.RoundedBorder()).
				BorderForeground(colorWarn).
				Background(colorSurface).
				Padding(0, 2).
				Width(76)

	forcedBannerStyle = lipgloss.NewStyle().
				Border(lipgloss.RoundedBorder()).
				BorderForeground(colorDanger).
				Background(colorSurface).
				Padding(0, 2).
				Width(76)

	titleStyle = lipgloss.NewStyle().
			Bold(true).
			Foreground(colorText)

	subtitleStyle = lipgloss.NewStyle().
			Foreground(colorAccent)

	badgeLiveStyle = lipgloss.NewStyle().
			Bold(true).
			Foreground(colorBg).
			Background(colorLive).
			Padding(0, 1)

	badgeCyanStyle = lipgloss.NewStyle().
			Bold(true).
			Foreground(colorBg).
			Background(colorAccent).
			Padding(0, 1)

	badgeWarnStyle = lipgloss.NewStyle().
			Bold(true).
			Foreground(colorBg).
			Background(colorWarn).
			Padding(0, 1)

	badgeDangerStyle = lipgloss.NewStyle().
				Bold(true).
				Foreground(colorText).
				Background(colorDanger).
				Padding(0, 1)

	menuItemStyle = lipgloss.NewStyle().
			Foreground(colorMuted).
			Padding(0, 2)

	selectedItemStyle = lipgloss.NewStyle().
				Bold(true).
				Foreground(colorText).
				Background(colorBorder).
				Padding(0, 2)

	panelStyle = lipgloss.NewStyle().
			Border(lipgloss.RoundedBorder()).
			BorderForeground(colorBorder).
			Background(colorSurface).
			Padding(1, 2).
			Width(76)

	okStyle = lipgloss.NewStyle().
		Bold(true).
		Foreground(colorLive)

	warnStyle = lipgloss.NewStyle().
			Bold(true).
			Foreground(colorWarn)

	errStyle = lipgloss.NewStyle().
			Bold(true).
			Foreground(colorDanger)

	hintStyle = lipgloss.NewStyle().
			Foreground(colorMuted)
)

var spinnerFrames = []string{"⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"}

func renderProgressBar(frame int, width int) string {
	if width < 10 {
		width = 24
	}
	pos := frame % (width * 2)
	if pos >= width {
		pos = width*2 - pos - 1
	}
	var b strings.Builder
	for i := 0; i < width; i++ {
		if i >= pos-3 && i <= pos+3 {
			b.WriteString(lipgloss.NewStyle().Foreground(colorAccent).Render("━"))
		} else {
			b.WriteString(lipgloss.NewStyle().Foreground(colorBorder).Render("─"))
		}
	}
	return b.String()
}
