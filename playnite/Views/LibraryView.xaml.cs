using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using Playnite.SDK;
using Playnite.SDK.Models;

namespace AwNext.Playnite.Views
{
    public class LibraryViewModel : ObservableObject
    {
        private List<LibraryRow> rows = new List<LibraryRow>();
        private string search = string.Empty;
        private int sortIndex;
        private string message = string.Empty;

        /// <summary>Every row found, by game; Rows is this list searched and sorted.</summary>
        internal Dictionary<Guid, LibraryRow> All { get; } = new Dictionary<Guid, LibraryRow>();

        public List<LibraryRow> Rows { get => rows; private set => SetValue(ref rows, value); }
        public string Message { get => message; set => SetValue(ref message, value); }

        public string Search
        {
            get => search;
            set
            {
                SetValue(ref search, value ?? string.Empty);
                Arrange();
            }
        }

        public int SortIndex
        {
            get => sortIndex;
            set
            {
                SetValue(ref sortIndex, value);
                Arrange();
            }
        }

        public void Arrange() => Rows = LibraryOverview.Arrange(All.Values, Search, (LibrarySort)Math.Max(0, SortIndex));
    }

    /// <summary>
    /// The sidebar's view: every Playnite game AW Next has achievements for. It answers from AW Next's
    /// saved library first (one read, off the UI thread), then asks the live feed when it is there.
    /// </summary>
    public partial class LibraryView : UserControl
    {
        private const int LiveAtOnce = 4;
        private static readonly ILogger logger = LogManager.GetLogger();

        private readonly AwNextPlugin plugin;
        private readonly LibraryViewModel model = new LibraryViewModel();
        private bool closed;

        public LibraryView(AwNextPlugin plugin)
        {
            this.plugin = plugin;
            InitializeComponent();
            DataContext = model;
            plugin.GameUpdated += OnGameUpdated;
            _ = LoadAsync();
        }

        public void Close()
        {
            closed = true;
            plugin.GameUpdated -= OnGameUpdated;
        }

        private async Task LoadAsync()
        {
            model.Message = ResourceProvider.GetString("LOCAwNextLoading");
            if (!plugin.Offline.HasSavedLibrary)
            {
                model.Message = ResourceProvider.GetString(Directory.Exists(OfflineLibrary.DefaultFolder()) ? "LOCAwNextLibraryNoSave" : "LOCAwNextLibraryNotInstalled");
                return;
            }

            var games = plugin.PlayniteApi.Database.Games.Where(g => !g.Hidden).ToList();
            List<LibraryRow> found;
            try
            {
                found = await Task.Run(() => games.Select(OfflineRow).Where(r => r != null).ToList()).ConfigureAwait(true);
            }
            catch (Exception e)
            {
                logger.Error(e, "AW Next's saved library could not be read for the sidebar");
                model.Message = ResourceProvider.GetString("LOCAwNextLibraryNoSave");
                return;
            }

            found.ForEach(row => model.All[row.GameId] = row);
            Show();
            if (plugin.IsLive)
            {
                await RefreshLiveAsync(found.Select(r => r.GameId).ToList()).ConfigureAwait(true);
            }
        }

        private LibraryRow OfflineRow(Game game)
        {
            var reply = plugin.Offline.Ask(GameQuestion.For(plugin.FactsOf(game)));
            return LibraryOverview.Row(game.Id, game.Name, game.Hidden, ImagePath(game), reply);
        }

        private string ImagePath(Game game)
        {
            var image = string.IsNullOrEmpty(game.Icon) ? game.CoverImage : game.Icon;
            if (string.IsNullOrEmpty(image) || image.StartsWith("http", StringComparison.OrdinalIgnoreCase))
            {
                return string.IsNullOrEmpty(image) ? null : image;
            }

            var full = plugin.PlayniteApi.Database.GetFullFilePath(image);
            return File.Exists(full) ? full : null;
        }

        // A few at a time, so a big library does not flood AW Next; the list is sorted again once at the end.
        private async Task RefreshLiveAsync(List<Guid> ids)
        {
            using (var gate = new SemaphoreSlim(LiveAtOnce))
            {
                await Task.WhenAll(ids.Select(async id =>
                {
                    await gate.WaitAsync().ConfigureAwait(true);
                    try
                    {
                        await RefreshRowAsync(id, false).ConfigureAwait(true);
                    }
                    finally
                    {
                        gate.Release();
                    }
                })).ConfigureAwait(true);
            }

            Show();
        }

        private async Task RefreshRowAsync(Guid id, bool arrange)
        {
            var game = plugin.PlayniteApi.Database.Games.Get(id);
            if (closed || game == null)
            {
                return;
            }

            var reply = await plugin.AskLiveAsync(game).ConfigureAwait(true);
            if (reply == null || closed)
            {
                return;
            }

            var row = LibraryOverview.Row(game.Id, game.Name, game.Hidden, ImagePath(game), reply);
            if (row == null)
            {
                model.All.Remove(id);
            }
            else
            {
                model.All[id] = row;
            }

            if (arrange)
            {
                Show();
            }
        }

        private void Show()
        {
            model.Arrange();
            model.Message = model.All.Count == 0 ? ResourceProvider.GetString("LOCAwNextLibraryEmpty") : string.Empty;
        }

        private void OnGameUpdated(Game game)
        {
            if (game != null && !closed)
            {
                _ = RefreshRowAsync(game.Id, true);
            }
        }

        private void Row_Click(object sender, System.Windows.Input.MouseButtonEventArgs e)
        {
            if ((sender as FrameworkElement)?.DataContext is LibraryRow row)
            {
                plugin.OpenWindow(plugin.PlayniteApi.Database.Games.Get(row.GameId));
            }
        }
    }
}
