using System.ComponentModel;
using System.Windows;
using System.Windows.Controls;
using Playnite.SDK.Controls;
using Playnite.SDK.Models;

namespace AwNext.Playnite.Views
{
    /// <summary>
    /// The panels a theme places in a game's details: AwNext_Achievements (the first unlocks and
    /// "Show all"), AwNext_Progress (the "12 / 50" line) and the SuccessStory-shaped ones in
    /// PluginElements.cs. Each follows the selected game.
    /// </summary>
    public class GameElement : PluginUserControl
    {
        private readonly AwNextPlugin plugin;
        private readonly bool hideWithoutData;
        private Game shown;

        protected AchievementsViewModel Model { get; } = new AchievementsViewModel();

        /// <param name="hideWithoutData">Collapse while the game has nothing in AW Next: themes hide their section on that.</param>
        protected GameElement(AwNextPlugin plugin, bool hideWithoutData = false)
        {
            this.plugin = plugin;
            this.hideWithoutData = hideWithoutData;
            DataContext = Model;
            Unloaded += (s, e) => plugin.GameUpdated -= OnGameUpdated;
            Loaded += (s, e) => plugin.GameUpdated += OnGameUpdated;
            Model.PropertyChanged += OnModelPropertyChanged;
        }

        protected AwNextPlugin Plugin => plugin;

        protected Game Shown => shown;

        public override void GameContextChanged(Game oldContext, Game newContext)
        {
            shown = newContext;
            if (newContext != null)
            {
                Model.BeginLoading();
                _ = plugin.FillAsync(Model, newContext);
            }

            UpdateVisibility();
        }

        /// <summary>Whether there is something to draw for the game shown; used when hiding without data.</summary>
        protected virtual bool HasSomethingToShow() => Model.TotalCount > 0;

        /// <summary>Called on the UI thread when the model's list changed.</summary>
        protected virtual void OnItemsChanged()
        {
        }

        protected void OpenWindow() => plugin.OpenWindow(shown);

        private void OnModelPropertyChanged(object sender, PropertyChangedEventArgs e)
        {
            if (e.PropertyName != nameof(AchievementsViewModel.Items) && e.PropertyName != nameof(AchievementsViewModel.State))
            {
                return;
            }

            Dispatcher.Invoke(() =>
            {
                if (e.PropertyName == nameof(AchievementsViewModel.Items))
                {
                    OnItemsChanged();
                }

                UpdateVisibility();
            });
        }

        private void UpdateVisibility()
        {
            var visible = shown != null && (!hideWithoutData || (Model.State == PanelState.Ready && HasSomethingToShow()));
            Visibility = visible ? Visibility.Visible : Visibility.Collapsed;
        }

        private void OnGameUpdated(Game game)
        {
            if (shown != null && game != null && game.Id == shown.Id)
            {
                _ = plugin.FillAsync(Model, shown);
            }
        }
    }

    public class AchievementsElement : GameElement
    {
        public const int ItemsShown = 8;

        public AchievementsElement(AwNextPlugin plugin) : base(plugin)
        {
            Model.IconLimit = ItemsShown;
            var list = new AchievementsList { MaxItems = ItemsShown };
            list.ShowAllRequested += (s, e) => Plugin.OpenWindow(Shown);
            Content = list;
        }
    }

    public class ProgressElement : GameElement
    {
        public ProgressElement(AwNextPlugin plugin) : base(plugin)
        {
            Model.IconLimit = AchievementsViewModel.NoIcons;
            var text = new TextBlock();
            text.SetBinding(TextBlock.TextProperty, nameof(AchievementsViewModel.Summary));
            text.SetResourceReference(TextBlock.ForegroundProperty, "TextBrush");
            Content = text;
        }
    }
}
