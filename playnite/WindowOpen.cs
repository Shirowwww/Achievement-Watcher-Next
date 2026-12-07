using System;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Media;
using Playnite.SDK.Events;

namespace AwNext.Playnite
{
    /// <summary>
    /// What opens the achievements window from a Fullscreen theme's own shortcut. Selene shows "Y Achievements"
    /// on a game's page, but its add-on opens a list only from Playnite Achievements: once the theme reads
    /// AW Next, the prompt shows and Y did nothing, so AW Next answers Y while that prompt is on screen.
    /// </summary>
    public static class WindowOpen
    {
        // The elements a theme shows as its "Y: achievements" prompt, visible only when the game has some.
        private static readonly string[] ThemePrompts = { "SeleneAchievementsHint" };

        public const string PlayniteAchievementsType = "PlayniteAchievements.PlayniteAchievementsPlugin";

        public static bool ByController(ControllerInput button, ControllerInputState state) =>
            state == ControllerInputState.Pressed && button == ControllerInput.Y;

        public static bool IsThemePrompt(string name) => !string.IsNullOrEmpty(name) && Array.IndexOf(ThemePrompts, name) >= 0;

        /// <summary>True when one of those prompts is on screen under <paramref name="root"/>; UI thread only.</summary>
        public static bool ThemePromptShown(DependencyObject root)
        {
            var pending = new Stack<DependencyObject>();
            if (root != null)
            {
                pending.Push(root);
            }

            while (pending.Count > 0)
            {
                var node = pending.Pop();
                if (node is FrameworkElement element && IsThemePrompt(element.Name) && element.IsVisible)
                {
                    return true;
                }

                if (node is Visual || node is System.Windows.Media.Media3D.Visual3D)
                {
                    for (var i = VisualTreeHelper.GetChildrenCount(node) - 1; i >= 0; i--)
                    {
                        pending.Push(VisualTreeHelper.GetChild(node, i));
                    }
                }
            }

            return false;
        }
    }
}
