using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace AwNext.Playnite
{
    /// <summary>
    /// The achievements window in Fullscreen mode. Playnite hands an extension a transparent window
    /// without chrome there, and its own menus draw their backdrop and panel themselves; without them
    /// the list floated over the theme with nothing behind it.
    /// </summary>
    public static class FullscreenFrame
    {
        // Fullscreen views are laid out on a 1080p canvas that a Viewbox scales to the screen.
        private const double CanvasWidth = 1920;
        private const double CanvasHeight = 1080;
        private const double PanelWidth = 1000;
        private const double PanelMargin = 80;
        private const double PanelPadding = 24;
        // The list keeps its desktop font sizes: this brings them to the theme's 22px text on a TV.
        private const double ListScale = 1.7;

        public static readonly Brush FallbackBackdrop = Frozen(Color.FromArgb(0xC0, 0, 0, 0));
        public static readonly Brush FallbackPanel = Frozen(Color.FromRgb(0x14, 0x16, 0x1A));

        // Default names its menu panel OverlayMenuBackgroundBrush; themes like Solaris only have ControlBackgroundBrush.
        private static readonly string[] PanelKeys = { "OverlayMenuBackgroundBrush", "ControlBackgroundBrush" };
        private static readonly string[] BackdropKeys = { "OverlayBrush" };

        /// <summary>The first of the keys the theme defines as a brush, or the fallback.</summary>
        public static Brush Pick(Func<string, object> lookup, Brush fallback, params string[] keys)
        {
            foreach (var key in keys)
            {
                if (lookup(key) is Brush brush)
                {
                    return brush;
                }
            }

            return fallback;
        }

        /// <summary>The title and the list in a centred panel over a dimmed screen, scaled like the theme's views.</summary>
        public static FrameworkElement Wrap(string title, UIElement list, Func<string, object> lookup)
        {
            var heading = new TextBlock
            {
                Text = title,
                FontSize = 20,
                FontWeight = FontWeights.SemiBold,
                TextTrimming = TextTrimming.CharacterEllipsis,
                Margin = new Thickness(0, 0, 0, 8),
            };
            heading.SetResourceReference(TextBlock.ForegroundProperty, "TextBrush");
            DockPanel.SetDock(heading, Dock.Top);

            var body = new DockPanel { LayoutTransform = new ScaleTransform(ListScale, ListScale) };
            body.Children.Add(heading);
            body.Children.Add(list);

            var canvas = new Grid { Width = CanvasWidth, Height = CanvasHeight };
            canvas.Children.Add(new Border
            {
                Width = PanelWidth,
                Margin = new Thickness(0, PanelMargin, 0, PanelMargin),
                CornerRadius = new CornerRadius(3),
                Padding = new Thickness(PanelPadding),
                Background = Pick(lookup, FallbackPanel, PanelKeys),
                Child = body,
            });

            var screen = new Grid { Background = Pick(lookup, FallbackBackdrop, BackdropKeys) };
            screen.Children.Add(new Viewbox { Child = canvas });
            return screen;
        }

        private static Brush Frozen(Color color)
        {
            var brush = new SolidColorBrush(color);
            brush.Freeze();
            return brush;
        }
    }
}
