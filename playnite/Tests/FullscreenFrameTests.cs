using System.Collections.Generic;
using System.Windows.Media;
using AwNext.Playnite;
using Xunit;

namespace AwNext.Playnite.Tests
{
    public class FullscreenFrameTests
    {
        private static readonly Brush Fallback = Brushes.Black;

        private static object Lookup(Dictionary<string, object> theme, string key) =>
            theme.TryGetValue(key, out var value) ? value : null;

        [Fact]
        public void Pick_TakesTheFirstKeyTheThemeDefines()
        {
            var theme = new Dictionary<string, object> { ["ControlBackgroundBrush"] = Brushes.Navy };

            var brush = FullscreenFrame.Pick(key => Lookup(theme, key), Fallback, "OverlayMenuBackgroundBrush", "ControlBackgroundBrush");

            Assert.Same(Brushes.Navy, brush);
        }

        [Fact]
        public void Pick_PrefersEarlierKeys_WhenSeveralAreDefined()
        {
            var theme = new Dictionary<string, object> { ["OverlayMenuBackgroundBrush"] = Brushes.Teal, ["ControlBackgroundBrush"] = Brushes.Navy };

            var brush = FullscreenFrame.Pick(key => Lookup(theme, key), Fallback, "OverlayMenuBackgroundBrush", "ControlBackgroundBrush");

            Assert.Same(Brushes.Teal, brush);
        }

        [Fact]
        public void Pick_SkipsAResourceThatIsNotABrush()
        {
            var theme = new Dictionary<string, object> { ["OverlayMenuBackgroundBrush"] = Colors.Teal, ["ControlBackgroundBrush"] = Brushes.Navy };

            var brush = FullscreenFrame.Pick(key => Lookup(theme, key), Fallback, "OverlayMenuBackgroundBrush", "ControlBackgroundBrush");

            Assert.Same(Brushes.Navy, brush);
        }

        [Fact]
        public void Pick_FallsBack_WhenTheThemeDefinesNoneOfTheKeys()
        {
            var brush = FullscreenFrame.Pick(key => null, Fallback, "OverlayBrush");

            Assert.Same(Fallback, brush);
        }

        [Fact]
        public void Fallbacks_AreOpaqueEnoughToHideTheThemeBehind()
        {
            Assert.Equal(255, ((SolidColorBrush)FullscreenFrame.FallbackPanel).Color.A);
            Assert.True(((SolidColorBrush)FullscreenFrame.FallbackBackdrop).Color.A >= 0xB0);
        }
    }
}
