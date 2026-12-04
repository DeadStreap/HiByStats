import { renderOverview } from './overview.js';
import { renderArtistsTab } from './artists.js';
import { renderAlbumsTab } from './albums.js';
import { renderTracksTab } from './tracks.js';
import { renderYearsTab } from './years.js';
import { renderCompareTab } from './compare.js';
import { renderSnapsTab } from './snaps.js';
import { renderAboutTab } from './about.js';
import { scheduleCovers } from '../../services/player/covers.js';

export function renderDash() {
  renderOverview();
  renderArtistsTab();
  renderAlbumsTab();
  renderTracksTab();
  renderYearsTab();
  renderCompareTab();
  renderSnapsTab();
  renderAboutTab();
  scheduleCovers();
}
