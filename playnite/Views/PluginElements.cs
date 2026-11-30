using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Data;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Shapes;
using Playnite.SDK;

namespace AwNext.Playnite.Views
{
    /// <summary>Theme resources and the trophy glyph shared by the SuccessStory-shaped elements.</summary>
    internal static class Look
    {
        // A cup with two handles on a 24 by 24 grid; even-odd filling cuts the handles' holes.
        internal const string TrophyData = "M6,2 H18 V4 H22 V8 C22,10.8 19.9,12.6 17.3,12.9 C16.5,15 14.7,16.5 12.9,16.9 V19 H16 V22 H8 V19 H11.1 V16.9 C9.3,16.5 7.5,15 6.7,12.9 C4.1,12.6 2,10.8 2,8 V4 H6 Z M4,6 V8 C4,9.4 5,10.5 6.2,10.9 C6.1,10.3 6,9.7 6,9 V6 Z M18,6 V9 C18,9.7 17.9,10.3 17.8,10.9 C19,10.5 20,9.4 20,8 V6 Z";

        private static readonly Lazy<Geometry> TrophyShape = new Lazy<Geometry>(() =>
        {
            var shape = Geometry.Parse(TrophyData);
            shape.Freeze();
            return shape;
        });

        public static FrameworkElement Trophy(double size)
        {
            var path = new Path { Data = TrophyShape.Value, Stretch = Stretch.Uniform, Width = size, Height = size, VerticalAlignment = VerticalAlignment.Center };
            path.SetResourceReference(Shape.FillProperty, "GlyphBrush");
            return path;
        }

        public static TextBlock Text(string fontSize = "FontSize")
        {
            var text = new TextBlock { VerticalAlignment = VerticalAlignment.Center, TextTrimming = TextTrimming.CharacterEllipsis };
            text.SetResourceReference(TextBlock.ForegroundProperty, "TextBrush");
            text.SetResourceReference(TextBlock.FontSizeProperty, fontSize);
            return text;
        }

        public static TextBlock Text(string value, string fontSize)
        {
            var text = Text(fontSize);
            text.Text = value;
            return text;
        }

        public static void BindCounts(TextBlock text, string format)
        {
            var counts = new MultiBinding { StringFormat = format };
            counts.Bindings.Add(new Binding(nameof(AchievementsViewModel.UnlockedCount)));
            counts.Bindings.Add(new Binding(nameof(AchievementsViewModel.TotalCount)));
            counts.Bindings.Add(new Binding(nameof(AchievementsViewModel.Percent)));
            text.SetBinding(TextBlock.TextProperty, counts);
        }

        public static string Loc(string key) => ResourceProvider.GetString(key);

        /// <summary>Name, description and date of one achievement, for a tooltip.</summary>
        public static object Tip(AchievementItem item)
        {
            var tip = new StackPanel { MaxWidth = 320 };
            tip.Children.Add(new TextBlock { Text = item.Name, FontWeight = FontWeights.SemiBold, TextWrapping = TextWrapping.Wrap });
            if (!string.IsNullOrEmpty(item.Description))
            {
                tip.Children.Add(new TextBlock { Text = item.Description, TextWrapping = TextWrapping.Wrap });
            }

            if (!string.IsNullOrEmpty(item.Detail))
            {
                tip.Children.Add(new TextBlock { Text = item.Detail, Opacity = 0.7, TextWrapping = TextWrapping.Wrap });
            }

            return tip;
        }

        /// <summary>A list inside a page that scrolls hands the wheel on once it reaches an end.</summary>
        public static void PassWheelAtEnds(ScrollViewer scroller)
        {
            scroller.PreviewMouseWheel += (s, e) =>
            {
                var atEnd = scroller.ScrollableHeight <= 0
                    || (e.Delta > 0 && scroller.VerticalOffset <= 0)
                    || (e.Delta < 0 && scroller.VerticalOffset >= scroller.ScrollableHeight);
                var parent = VisualTreeHelper.GetParent(scroller) as UIElement;
                if (!atEnd || parent == null)
                {
                    return;
                }

                e.Handled = true;
                parent.RaiseEvent(new MouseWheelEventArgs(e.MouseDevice, e.Timestamp, e.Delta) { RoutedEvent = UIElement.MouseWheelEvent, Source = scroller });
            };
        }
    }

    /// <summary>SuccessStory_PluginButton: a trophy and "12 / 50", opening the achievements window.</summary>
    public class ButtonElement : GameElement
    {
        public ButtonElement(AwNextPlugin plugin) : base(plugin, true)
        {
            Model.IconLimit = AchievementsViewModel.NoIcons;
            var counts = Look.Text();
            counts.Margin = new Thickness(6, 0, 0, 0);
            Look.BindCounts(counts, "{0} / {1}");
            var face = new StackPanel { Orientation = Orientation.Horizontal };
            face.Children.Add(Look.Trophy(16));
            face.Children.Add(counts);
            var button = new Button { Content = face, Padding = new Thickness(10, 4, 10, 4), HorizontalAlignment = HorizontalAlignment.Left };
            button.SetBinding(ToolTipProperty, nameof(AchievementsViewModel.Summary));
            button.Click += (s, e) => OpenWindow();
            Content = button;
        }
    }

    /// <summary>SuccessStory_PluginViewItem: a small trophy and the percentage, for game lists.</summary>
    public class ViewItemElement : GameElement
    {
        public ViewItemElement(AwNextPlugin plugin) : base(plugin, true)
        {
            Model.IconLimit = AchievementsViewModel.NoIcons;
            var percent = Look.Text("FontSizeSmall");
            percent.Margin = new Thickness(4, 0, 0, 0);
            Look.BindCounts(percent, Look.Loc("LOCAwNextPercentOnly"));
            var face = new StackPanel { Orientation = Orientation.Horizontal };
            face.Children.Add(Look.Trophy(12));
            face.Children.Add(percent);
            face.SetBinding(ToolTipProperty, nameof(AchievementsViewModel.Summary));
            Content = face;
        }
    }

    /// <summary>SuccessStory_PluginProgressBar: a bar with "12 / 50 (24%)".</summary>
    public class ProgressBarElement : GameElement
    {
        public ProgressBarElement(AwNextPlugin plugin) : base(plugin, true)
        {
            Model.IconLimit = AchievementsViewModel.NoIcons;
            var bar = new ProgressBar { Maximum = 100, Height = 8, VerticalAlignment = VerticalAlignment.Center };
            bar.SetBinding(RangeBase.ValueProperty, new Binding(nameof(AchievementsViewModel.Percent)) { Mode = BindingMode.OneWay });
            var counts = Look.Text("FontSizeSmall");
            counts.Margin = new Thickness(10, 0, 0, 0);
            Look.BindCounts(counts, Look.Loc("LOCAwNextCountsPercent"));
            DockPanel.SetDock(counts, Dock.Right);
            var row = new DockPanel { LastChildFill = true };
            row.Children.Add(counts);
            row.Children.Add(bar);
            Content = row;
        }
    }

    /// <summary>
    /// SuccessStory_PluginCompactList, _PluginCompactUnlocked and _PluginCompactLocked: one row of
    /// icons, "+N" for those that do not fit; a click opens the window.
    /// </summary>
    public class CompactElement : GameElement
    {
        public const int IconsFetched = 40;
        private const double IconSize = 40;
        private const double ItemWidth = IconSize + 4;
        private const double MoreWidth = 44;
        private const int ShownWithoutWidth = 10;

        private readonly Func<AchievementItem, bool> filter;
        private readonly StackPanel row = new StackPanel { Orientation = Orientation.Horizontal, ClipToBounds = true };
        private double laidOutWidth = -1;

        public CompactElement(AwNextPlugin plugin, Func<AchievementItem, bool> filter) : base(plugin, true)
        {
            this.filter = filter ?? (item => true);
            Model.IconLimit = IconsFetched;
            Model.IconFilter = this.filter;
            Cursor = Cursors.Hand;
            Content = row;
            SizeChanged += (s, e) => Rebuild(false);
            MouseLeftButtonUp += (s, e) => OpenWindow();
        }

        protected override bool HasSomethingToShow() => Model.Items.Any(filter);

        protected override void OnItemsChanged() => Rebuild(true);

        private void Rebuild(bool itemsChanged)
        {
            var width = ActualWidth > 0 ? ActualWidth : ItemWidth * ShownWithoutWidth;
            if (!itemsChanged && Math.Abs(width - laidOutWidth) < 1)
            {
                return;
            }

            laidOutWidth = width;
            var items = Model.Items.Where(filter).ToList();
            var shown = CompactRow.Shown(items.Count, width, ItemWidth, MoreWidth);
            row.Children.Clear();
            items.Take(shown).ToList().ForEach(item => row.Children.Add(Icon(item)));
            if (shown < items.Count)
            {
                var more = Look.Text("+" + (items.Count - shown).ToString(CultureInfo.CurrentCulture), "FontSize");
                more.Margin = new Thickness(6, 0, 0, 0);
                row.Children.Add(more);
            }
        }

        private static FrameworkElement Icon(AchievementItem item)
        {
            var image = new Image { Stretch = Stretch.UniformToFill, Opacity = item.Unlocked ? 1 : 0.45 };
            image.SetBinding(Image.SourceProperty, new Binding(nameof(AchievementItem.Icon)) { Source = item });
            var frame = new Border { Width = IconSize, Height = IconSize, CornerRadius = new CornerRadius(4), Margin = new Thickness(0, 0, ItemWidth - IconSize, 0), Child = image, ToolTip = Look.Tip(item) };
            frame.SetResourceReference(Border.BackgroundProperty, "NormalBrush");
            return frame;
        }
    }

    /// <summary>SuccessStory_PluginChart: unlocks per day as plain bars.</summary>
    public class ChartElement : GameElement
    {
        private const double BarsHeight = 80;
        private readonly Grid layout = new Grid();

        public ChartElement(AwNextPlugin plugin) : base(plugin, true)
        {
            Model.IconLimit = AchievementsViewModel.NoIcons;
            Content = layout;
        }

        protected override bool HasSomethingToShow() => UnlockChart.Days(Model.Items).Count > 0;

        protected override void OnItemsChanged()
        {
            layout.Children.Clear();
            layout.RowDefinitions.Clear();
            var days = UnlockChart.Days(Model.Items);
            if (days.Count == 0)
            {
                return;
            }

            layout.RowDefinitions.Add(new RowDefinition { Height = new GridLength(BarsHeight) });
            layout.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            layout.Children.Add(Bars(days));
            var dates = Dates(days);
            Grid.SetRow(dates, 1);
            layout.Children.Add(dates);
        }

        private static UIElement Bars(List<DayCount> days)
        {
            var most = Math.Max(1, days.Max(d => d.Count));
            var bars = new UniformGrid { Rows = 1, Columns = days.Count };
            foreach (var day in days)
            {
                var bar = new Border { VerticalAlignment = VerticalAlignment.Bottom, Margin = new Thickness(1, 0, 1, 0), Height = day.Count == 0 ? 0 : Math.Max(2, BarsHeight * day.Count / most) };
                bar.SetResourceReference(Border.BackgroundProperty, "GlyphBrush");
                var cell = new Grid { Background = Brushes.Transparent, ToolTip = string.Format(CultureInfo.CurrentCulture, Look.Loc("LOCAwNextChartDay"), day.Day.ToString("d", CultureInfo.CurrentCulture), day.Count) };
                cell.Children.Add(bar);
                bars.Children.Add(cell);
            }

            return bars;
        }

        private static UIElement Dates(List<DayCount> days)
        {
            var first = Look.Text(days[0].Day.ToString("d", CultureInfo.CurrentCulture), "FontSizeSmall");
            var last = Look.Text(days[days.Count - 1].Day.ToString("d", CultureInfo.CurrentCulture), "FontSizeSmall");
            last.HorizontalAlignment = HorizontalAlignment.Right;
            var row = new Grid { Margin = new Thickness(0, 4, 0, 0), Opacity = 0.7 };
            row.Children.Add(first);
            row.Children.Add(last);
            return row;
        }
    }

    /// <summary>SuccessStory_PluginUserStats: what AW Next knows, as a small table.</summary>
    public class UserStatsElement : GameElement
    {
        private readonly Grid table = new Grid();

        public UserStatsElement(AwNextPlugin plugin) : base(plugin, true)
        {
            Model.IconLimit = AchievementsViewModel.NoIcons;
            table.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            table.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            Content = table;
        }

        protected override void OnItemsChanged()
        {
            table.Children.Clear();
            table.RowDefinitions.Clear();
            var stats = UserStats.From(Model.Items);
            var culture = CultureInfo.CurrentCulture;
            AddRow("LOCAwNextStatsUnlocked", stats.Unlocked.ToString(culture));
            AddRow("LOCAwNextStatsLocked", stats.Locked.ToString(culture));
            if (stats.Rarest != null)
            {
                AddRow("LOCAwNextStatsRarest", stats.Rarest.Name + ", " + string.Format(culture, Look.Loc("LOCAwNextRarity"), stats.Rarest.Rarity.Value));
            }

            if (stats.Last != null)
            {
                AddRow("LOCAwNextStatsLast", stats.Last.Name + ", " + DateTimeOffset.FromUnixTimeSeconds(stats.Last.UnlockedAt).LocalDateTime.ToString("g", culture));
            }
        }

        private void AddRow(string labelKey, string value)
        {
            var at = table.RowDefinitions.Count;
            table.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            var label = Look.Text(Look.Loc(labelKey), "FontSize");
            label.Opacity = 0.7;
            label.Margin = new Thickness(0, 2, 16, 2);
            var shown = Look.Text(value, "FontSize");
            Grid.SetRow(label, at);
            Grid.SetRow(shown, at);
            Grid.SetColumn(shown, 1);
            table.Children.Add(label);
            table.Children.Add(shown);
        }
    }

    /// <summary>SuccessStory_PluginList: the whole list, scrolling inside the height the theme gives it.</summary>
    public class ListElement : GameElement
    {
        public ListElement(AwNextPlugin plugin) : base(plugin, true)
        {
            var scroller = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = new AchievementsList() };
            Look.PassWheelAtEnds(scroller);
            Content = scroller;
        }
    }
}
