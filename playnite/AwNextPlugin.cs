using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using AwNext.Playnite.Views;
using Playnite.SDK;
using Playnite.SDK.Events;
using Playnite.SDK.Models;
using Playnite.SDK.Plugins;

namespace AwNext.Playnite
{
    /// <summary>
    /// AW Next's achievements in Playnite. AW Next finds the game and its achievements; this only
    /// asks for them on AW Next's local feed and draws them: in a window from the game's menu, in the
    /// panels a theme can place (AwNext_Achievements, AwNext_Progress, the SuccessStory-shaped
    /// AwNext_Plugin* ones) and in a sidebar view of the whole library.
    /// </summary>
    public class AwNextPlugin : GenericPlugin
    {
        private static readonly ILogger logger = LogManager.GetLogger();

        // Playnite's own Steam library: its games carry their Steam AppID as GameId.
        private static readonly Guid SteamLibraryId = Guid.Parse("CB91DFC9-B977-43BF-8E70-55F46E410FAB");

        private readonly AwNextSettingsViewModel settings;
        private readonly ConcurrentDictionary<Guid, string> awIds = new ConcurrentDictionary<Guid, string>();
        private readonly Dictionary<Guid, Task<Answer>> inFlight = new Dictionary<Guid, Task<Answer>>();
        private Window openWindow;
        private ScrollViewer openScroller;
        private BridgeClient client;
        private readonly OfflineLibrary offline = new OfflineLibrary(OfflineLibrary.DefaultFolder());
        private Game themeGame;
        private readonly LibraryTally library = new LibraryTally();
        private readonly object publishGate = new object();

        public override Guid Id { get; } = Guid.Parse("4ae86d6e-6590-497f-adf9-0d373068627d");

        /// <summary>Raised on the UI thread when AW Next announces an unlock for a game shown here.</summary>
        public event Action<Game> GameUpdated;

        /// <summary>The selected game's counts, bound by themes as {PluginSettings Plugin=AwNext, Path=...}.</summary>
        public ThemeData ThemeData { get; } = new ThemeData();

        public AwNextPlugin(IPlayniteAPI api) : base(api)
        {
            settings = new AwNextSettingsViewModel(this);
            Properties = new GenericPluginProperties { HasSettings = true };
            AddCustomElementSupport(new AddCustomElementSupportArgs
            {
                SourceName = ThemeMigration.OurSource,
                ElementList = new List<string> { "Achievements", "Progress" }.Concat(SuccessStoryElements.Keys).ToList(),
            });
            AddSettingsSupport(new AddSettingsSupportArgs { SourceName = "AwNext", SettingsRoot = nameof(ThemeData) });
            WireThemeCommands();
            GameUpdated += game =>
            {
                if (themeGame != null && game != null && game.Id == themeGame.Id)
                {
                    _ = FillThemeAsync(themeGame);
                }
                else if (game != null)
                {
                    // An unlock in another game still moves the library figures.
                    _ = AskSharedAsync(game);
                }
            };
        }

        public override void OnGameSelected(OnGameSelectedEventArgs args)
        {
            themeGame = args.NewValue != null && args.NewValue.Count == 1 ? args.NewValue[0] : null;
            _ = FillThemeAsync(themeGame);
        }

        public override void OnApplicationStarted(OnApplicationStartedEventArgs args)
        {
            Connect();
            _ = GatherLibraryAsync();
        }

        public override void OnApplicationStopped(OnApplicationStoppedEventArgs args) => client?.Dispose();

        public override ISettings GetSettings(bool firstRunSettings) => settings;

        public override UserControl GetSettingsView(bool firstRunSettings) => new AwNextSettingsView();

        // The slots SuccessStory themes place, under the same names: AwNext_PluginButton...
        private static readonly Dictionary<string, Func<AwNextPlugin, Control>> SuccessStoryElements = new Dictionary<string, Func<AwNextPlugin, Control>>
        {
            ["PluginButton"] = p => new ButtonElement(p),
            ["PluginViewItem"] = p => new ViewItemElement(p),
            ["PluginProgressBar"] = p => new ProgressBarElement(p),
            ["PluginCompactList"] = p => new CompactElement(p, null),
            ["PluginCompactUnlocked"] = p => new CompactElement(p, item => item.Unlocked),
            ["PluginCompactLocked"] = p => new CompactElement(p, item => !item.Unlocked),
            ["PluginChart"] = p => new ChartElement(p),
            ["PluginUserStats"] = p => new UserStatsElement(p),
            ["PluginList"] = p => new ListElement(p),
        };

        public override Control GetGameViewControl(GetGameViewControlArgs args)
        {
            switch (args.Name)
            {
                case "Achievements":
                    return new AchievementsElement(this);
                case "Progress":
                    return new ProgressElement(this);
                default:
                    return SuccessStoryElements.TryGetValue(args.Name ?? string.Empty, out var make) ? make(this) : null;
            }
        }

        public override IEnumerable<SidebarItem> GetSidebarItems()
        {
            LibraryView view = null;
            yield return new SidebarItem
            {
                Title = ResourceProvider.GetString("LOCAwNextMenu"),
                Icon = IconFile,
                Type = SiderbarItemType.View,
                Opened = () => view = new LibraryView(this),
                Closed = () => view?.Close(),
            };
        }

        internal static string IconFile => System.IO.Path.Combine(ExtensionFolder, "icon.png");

        internal static string ExtensionFolder => System.IO.Path.GetDirectoryName(typeof(AwNextPlugin).Assembly.Location);

        /// <summary>Where Playnite keeps desktop and fullscreen themes; a portable copy keeps them in its own folder, as ConfigurationPath says.</summary>
        internal string[] ThemesFolders => new[] { "Desktop", "Fullscreen" }
            .Select(mode => System.IO.Path.Combine(PlayniteApi.Paths.ConfigurationPath, "Themes", mode))
            .ToArray();

        internal bool IsLive => client != null && client.IsOpen;

        internal OfflineLibrary Offline => offline;

        public override IEnumerable<GameMenuItem> GetGameMenuItems(GetGameMenuItemsArgs args)
        {
            if (args.Games.Count != 1)
            {
                yield break;
            }

            var game = args.Games[0];
            yield return new GameMenuItem
            {
                Description = ResourceProvider.GetString("LOCAwNextMenu"),
                Icon = IconFile,
                Action = a => OpenWindow(game),
            };
        }

        internal void Reconnect()
        {
            client?.Dispose();
            Connect();
        }

        private void Connect()
        {
            client = new BridgeClient(() => settings.Settings);
            client.Connected += () => RaiseForAll();
            client.GameChanged += OnAwGameChanged;
            client.Start();
        }

        /// <summary>Asks AW Next for the game and paints the answer into the model.</summary>
        public async Task FillAsync(AchievementsViewModel model, Game game)
        {
            var asked = model.NextQuestion();
            var answer = await AskSharedAsync(game).ConfigureAwait(true);
            if (!model.IsCurrent(asked))
            {
                return;
            }

            model.Show(answer.Reply, answer.Online, CultureInfo.CurrentCulture);
            _ = model.LoadIconsAsync(settings.Settings.Login);
        }

        internal sealed class Answer
        {
            public BridgeReply Reply;
            public bool Online;
        }

        /// <summary>
        /// AW Next's live answer, or its saved library's when it is closed, closes meanwhile or stays silent.
        /// </summary>
        internal static async Task<Answer> AnswerAsync(bool online, Func<Task<BridgeReply>> live, Func<Task<BridgeReply>> saved, Func<bool> stillOnline)
        {
            var reply = online ? await live().ConfigureAwait(false) : null;
            if (reply != null)
            {
                return new Answer { Reply = reply, Online = stillOnline() };
            }

            return new Answer { Reply = await saved().ConfigureAwait(false), Online = false };
        }

        // A game page holds up to a dozen panels: those asking at once share one question.
        private Task<Answer> AskSharedAsync(Game game)
        {
            Task<Answer> pending;
            lock (inFlight)
            {
                if (inFlight.TryGetValue(game.Id, out pending))
                {
                    return pending;
                }

                pending = AskNowAsync(game);
                inFlight[game.Id] = pending;
            }

            pending.ContinueWith(done => { lock (inFlight) { inFlight.Remove(game.Id); } }, TaskScheduler.Default);
            return pending;
        }

        private async Task<Answer> AskNowAsync(Game game)
        {
            var current = client;
            var online = current != null && current.IsOpen;
            var answer = await AnswerAsync(online, () => AskAsync(current, game), () => AskOfflineAsync(game), () => current.IsOpen).ConfigureAwait(false);
            if (library.Record(game.Id, game.Hidden, answer.Reply) && Volatile.Read(ref bulkRefreshes) == 0)
            {
                PublishLibrary();
            }

            return answer;
        }

        // One pass over AW Next's saved library at start, off the UI thread; live answers asked
        // later for any reason replace a game's entry, so the figures follow unlocks without a rescan.
        private async Task GatherLibraryAsync()
        {
            if (!offline.HasSavedLibrary)
            {
                return;
            }

            var games = PlayniteApi.Database.Games.Where(g => !g.Hidden).ToList();
            try
            {
                await Task.Run(() => games.ForEach(g => library.Record(g.Id, false, offline.Ask(GameQuestion.For(FactsOf(g))), onlyIfNew: true))).ConfigureAwait(false);
            }
            catch (Exception e)
            {
                logger.Error(e, "AW Next's saved library could not be read for the library figures");
                return;
            }

            PublishLibrary();
        }

        // Summed under a lock so two updates reach the UI thread in the order they were summed.
        private void PublishLibrary()
        {
            lock (publishGate)
            {
                var score = library.Score();
                var games = library.Games().Select(pair => SummaryOf(pair.Key, pair.Value)).Where(summary => summary != null).ToList();
                Application.Current?.Dispatcher.BeginInvoke(new Action(() =>
                {
                    ThemeData.ShowLibrary(score);
                    ThemeData.ShowLibraryGames(games);
                }));
            }
        }

        // A game removed from Playnite since its answer was kept has no card.
        private ThemeGameSummary SummaryOf(Guid id, GameTally tally)
        {
            var game = PlayniteApi.Database.Games.Get(id);
            if (game == null)
            {
                return null;
            }

            var facts = new LibraryGame
            {
                Id = id,
                Name = game.Name,
                SortingName = game.SortingName,
                Platform = game.Source?.Name,
                ProviderKey = ThemeKeys.ProviderOf(game.PluginId),
                CoverImagePath = PictureOf(game.CoverImage) ?? PictureOf(game.Icon),
                LastPlayed = game.LastActivity,
                Tally = tally,
            };
            return new ThemeGameSummary(facts, new RelayCommand(() => OpenWindow(PlayniteApi.Database.Games.Get(id))));
        }

        private string PictureOf(string databasePath) =>
            string.IsNullOrWhiteSpace(databasePath) ? null : PlayniteApi.Database.GetFullFilePath(databasePath);

        private const int RecentGames = 10;
        private int bulkRefreshes;

        // The commands of the theme views; with no game selected the game ones do nothing.
        private void WireThemeCommands()
        {
            ThemeData.OpenManageAchievementsWindow = new RelayCommand(() => OpenWindow(themeGame));
            ThemeData.SingleGameRefreshCommand = new RelayCommand(() => _ = themeGame == null ? Task.CompletedTask : FillThemeAsync(themeGame));
            ThemeData.FullRefreshCommand = new RelayCommand(() => _ = RefreshLibraryAsync(games => games));
            ThemeData.InstalledRefreshCommand = new RelayCommand(() => _ = RefreshLibraryAsync(games => games.Where(g => g.IsInstalled)));
            ThemeData.FavoritesRefreshCommand = new RelayCommand(() => _ = RefreshLibraryAsync(games => games.Where(g => g.Favorite)));
            ThemeData.RecentRefreshCommand = new RelayCommand(() => _ = RefreshLibraryAsync(games =>
                games.Where(g => g.LastActivity.HasValue).OrderByDescending(g => g.LastActivity).Take(RecentGames)));
        }

        // One game at a time so a full refresh never floods AW Next's feed, and the library is
        // published once at the end rather than rebuilt after every game.
        private async Task RefreshLibraryAsync(Func<IEnumerable<Game>, IEnumerable<Game>> pick)
        {
            var games = pick(PlayniteApi.Database.Games.Where(g => !g.Hidden)).ToList();
            Interlocked.Increment(ref bulkRefreshes);
            try
            {
                foreach (var game in games)
                {
                    await AskSharedAsync(game).ConfigureAwait(false);
                }
            }
            catch (Exception e)
            {
                logger.Error(e, "AW Next could not be asked again about the library");
            }
            finally
            {
                Interlocked.Decrement(ref bulkRefreshes);
                PublishLibrary();
            }
        }

        /// <summary>The live answer for the sidebar, or null when AW Next is not connected.</summary>
        internal async Task<BridgeReply> AskLiveAsync(Game game)
        {
            var answer = await AskSharedAsync(game).ConfigureAwait(false);
            return answer.Online ? answer.Reply : null;
        }

        /// <summary>Same question for the theme counts; cleared first so the last game's numbers never linger.</summary>
        private async Task FillThemeAsync(Game game)
        {
            var asked = ThemeData.NextQuestion();
            ThemeData.Show(null);
            if (game == null)
            {
                return;
            }

            var answer = await AskSharedAsync(game).ConfigureAwait(true);
            if (ThemeData.IsCurrent(asked))
            {
                ThemeData.Show(answer.Reply);
                var shown = ThemeData.GameAchievements;
                var login = settings.Settings.Login;
                _ = ThemeAchievement.LoadIconsAsync(shown, () => ReferenceEquals(shown, ThemeData.GameAchievements), async url => await IconLoader.LoadAsync(url, login).ConfigureAwait(false));
            }
        }

        private async Task<BridgeReply> AskAsync(BridgeClient current, Game game)
        {
            BridgeReply reply = null;
            try
            {
                reply = await current.AskAsync(GameQuestion.For(FactsOf(game))).ConfigureAwait(true);
            }
            catch (Exception e)
            {
                logger.Error(e, $"AW Next request failed for {game.Name}");
            }

            if (reply != null && reply.Found && reply.Game != null)
            {
                awIds[game.Id] = reply.Game.Id;
            }

            return reply;
        }

        // AW Next is not running: the same question answered from the files its last scan left.
        private async Task<BridgeReply> AskOfflineAsync(Game game)
        {
            try
            {
                var question = GameQuestion.For(FactsOf(game));
                return await Task.Run(() => offline.Ask(question)).ConfigureAwait(true);
            }
            catch (Exception e)
            {
                logger.Error(e, $"AW Next's saved library could not be read for {game.Name}");
                return null;
            }
        }

        public void OpenWindow(Game game)
        {
            if (game == null)
            {
                return;
            }

            var model = new AchievementsViewModel();
            var window = PlayniteApi.Dialogs.CreateWindow(new WindowCreationOptions { ShowMinimizeButton = false, ShowMaximizeButton = true });
            window.Title = string.Format(ResourceProvider.GetString("LOCAwNextWindowTitle"), game.Name);
            window.Owner = PlayniteApi.Dialogs.GetCurrentAppWindow();
            var scroller = new ScrollViewer
            {
                Padding = new Thickness(16),
                VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
                Content = new AchievementsList { DataContext = model },
            };
            if (PlayniteApi.ApplicationInfo.Mode == ApplicationMode.Fullscreen)
            {
                // A transparent overlay without chrome: it covers the owner's screen and draws its own backdrop.
                window.WindowStartupLocation = WindowStartupLocation.CenterOwner;
                window.WindowState = WindowState.Maximized;
                window.Content = FullscreenFrame.Wrap(window.Title, scroller, ResourceProvider.GetResource);
            }
            else
            {
                window.Width = 620;
                window.Height = 720;
                window.WindowStartupLocation = WindowStartupLocation.CenterOwner;
                window.Content = scroller;
            }

            Action<Game> refresh = updated =>
            {
                if (updated != null && updated.Id == game.Id)
                {
                    _ = FillAsync(model, game);
                }
            };
            GameUpdated += refresh;
            window.PreviewKeyDown += (s, e) =>
            {
                if (WindowClose.ByKey(e.Key))
                {
                    e.Handled = true;
                    window.Close();
                    return;
                }

                var by = WindowScroll.ByKey(e.Key, scroller.ViewportHeight);
                if (by != 0)
                {
                    e.Handled = true;
                    scroller.ScrollToVerticalOffset(scroller.VerticalOffset + by);
                }
            };
            window.Closed += (s, e) =>
            {
                GameUpdated -= refresh;
                openWindow = null;
                openScroller = null;
            };
            openWindow = window;
            openScroller = scroller;
            _ = FillAsync(model, game);
            window.ShowDialog();
        }

        public override void OnControllerButtonStateChanged(OnControllerButtonStateChangedArgs args)
        {
            var window = openWindow;
            var scroller = openScroller;
            if (args == null)
            {
                return;
            }

            if (window == null)
            {
                if (WindowOpen.ByController(args.Button, args.State) && PlayniteApi.ApplicationInfo.Mode == ApplicationMode.Fullscreen)
                {
                    Application.Current?.Dispatcher.BeginInvoke(new Action(OpenFromThemePrompt));
                }

                return;
            }

            if (WindowClose.ByController(args.Button, args.State))
            {
                window.Dispatcher.BeginInvoke(new Action(window.Close));
            }
            else
            {
                // The scroller's ViewportHeight belongs to the UI thread.
                window.Dispatcher.BeginInvoke(new Action(() =>
                {
                    var by = scroller == null ? 0 : WindowScroll.ByController(args.Button, args.State, scroller.ViewportHeight);
                    if (by != 0)
                    {
                        scroller.ScrollToVerticalOffset(scroller.VerticalOffset + by);
                    }
                }));
            }
        }

        // With Playnite Achievements loaded, the theme's own add-on answers Y itself: one list, not two.
        private void OpenFromThemePrompt()
        {
            var game = themeGame ?? PlayniteApi.MainView?.SelectedGames?.FirstOrDefault();
            if (openWindow != null || game == null || !WindowOpen.ThemePromptShown(Application.Current?.MainWindow))
            {
                return;
            }

            if (PlayniteApi.Addons.Plugins.Any(p => p.GetType().FullName == WindowOpen.PlayniteAchievementsType))
            {
                return;
            }

            OpenWindow(game);
        }

        private void OnAwGameChanged(string awId)
        {
            var games = awIds.Where(pair => pair.Value == awId).Select(pair => PlayniteApi.Database.Games.Get(pair.Key)).Where(g => g != null).ToList();
            if (games.Count > 0)
            {
                Application.Current?.Dispatcher.BeginInvoke(new Action(() => games.ForEach(g => GameUpdated?.Invoke(g))));
            }
        }

        // AW Next came back: every panel on screen asks again.
        private void RaiseForAll()
        {
            // Raised on the feed's worker thread: the selection belongs to the UI thread, so it is read there.
            Application.Current?.Dispatcher.BeginInvoke(new Action(() =>
            {
                var selected = PlayniteApi.MainView?.SelectedGames?.ToList() ?? new List<Game>();
                selected.ForEach(g => GameUpdated?.Invoke(g));
            }));
        }

        /// <summary>What Playnite knows about the game, with its variables ({InstallDir}...) expanded.</summary>
        internal GameFacts FactsOf(Game game)
        {
            var facts = new GameFacts
            {
                Name = game.Name,
                InstallDirectory = Expand(game, game.InstallDirectory),
                SteamAppId = game.PluginId == SteamLibraryId ? game.GameId : null,
            };

            var play = game.GameActions?.FirstOrDefault(a => a != null && a.IsPlayAction) ?? game.GameActions?.FirstOrDefault();
            if (play != null && play.Type == GameActionType.File)
            {
                facts.PlayPath = Expand(game, play.Path);
                facts.PlayArguments = Expand(game, play.Arguments);
            }
            else if (play != null && play.Type == GameActionType.Emulator && game.Roms != null && game.Roms.Count > 0)
            {
                facts.RomPath = Expand(game, game.Roms[0].Path);
            }

            return facts;
        }

        private string Expand(Game game, string value)
        {
            if (string.IsNullOrEmpty(value))
            {
                return value;
            }

            try
            {
                return PlayniteApi.ExpandGameVariables(game, value);
            }
            catch (Exception e)
            {
                logger.Debug($"Could not expand '{value}' for {game.Name}: {e.Message}");
                return value;
            }
        }
    }
}
