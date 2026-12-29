package main

import "github.com/charmbracelet/lipgloss"

// FreeYourTV custom palette (distinct from Charm's default pink/purple theme).
var (
	colorBg      = lipgloss.Color("#0B0F17")
	colorSurface = lipgloss.Color("#131A26")
	colorBorder  = lipgloss.Color("#263244")
	colorAccent  = lipgloss.Color("#38BDF8") // Electric sky cyan
	colorLive    = lipgloss.Color("#22C55E") // Live emerald green
	colorText    = lipgloss.Color("#F4F4F5")
	colorMuted   = lipgloss.Color("#94A3B8")
	colorWarn    = lipgloss.Color("#F59E0B")
	colorDanger  = lipgloss.Color("#EF4444")

	headerBoxStyle = lipgloss.NewStyle().
			Border(lipgloss.RoundedBorder()).
			BorderForeground(colorAccent).
			Background(colorSurface).
			Padding(1, 3).
			MarginBottom(1)

	titleStyle = lipgloss.NewStyle().
			Bold(true).
			Foreground(colorText)

	subtitleStyle = lipgloss.NewStyle().
			Foreground(colorAccent)

	badgeStyle = lipgloss.NewStyle().
			Bold(true).
			Foreground(colorBg).
			Background(colorLive).
			Padding(0, 1)

	menuItemStyle = lipgloss.NewStyle().
			Foreground(colorMuted).
			PaddingLeft(2)

	selectedItemStyle = lipgloss.NewStyle().
				Bold(true).
				Foreground(colorText).
				Background(colorBorder).
				Padding(0, 2)

	panelStyle = lipgloss.NewStyle().
			Border(lipgloss.RoundedBorder()).
			BorderForeground(colorBorder).
			Padding(1, 2).
			MarginTop(1)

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
			Foreground(colorMuted).
			MarginTop(1)
)
