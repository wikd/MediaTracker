import {
  CastMember,
  MediaItemBase,
  MediaItemForProvider,
  MediaType,
} from 'src/entity/mediaItem';
import { AniList } from 'src/metadata/provider/anilist';
import { IGDB } from 'src/metadata/provider/igdb';
import { OpenLibrary } from 'src/metadata/provider/openlibrary';
import { RAWG } from 'src/metadata/provider/rawg';
import { GlobalConfiguration } from 'src/repository/globalSettings';
import { TMDbMovie, TMDbTv } from 'src/metadata/provider/tmdb';
import _ from 'lodash';
import { MetadataProvider } from 'src/metadata/metadataProvider';

const providers = <const>[
  new IGDB(),
  new RAWG(),
  new AniList(),
  new OpenLibrary(),
  new TMDbMovie(),
  new TMDbTv(),
];

class MetadataProviders {
  private readonly metadataProviders = new Map(
    _(providers)
      .groupBy((provider) => provider.mediaType)
      .mapValues(
        (value) => new Map(_.entries(_.keyBy(value, (value) => value.name)))
      )
      .entries()
      .value()
  );

  public has(mediaType: MediaType): boolean {
    return this.metadataProviders.has(mediaType);
  }

  public get(mediaType: MediaType, name?: string): MetadataProvider {
    if (name) {
      return this.metadataProviders.get(mediaType)?.get(name);
    }

    // Games have two providers. IGDB stays the default when Twitch
    // credentials are configured; RAWG takes over when only a RAWG
    // API key is present (Twitch dev registration requires SMS 2FA).
    if (mediaType === 'video_game') {
      const configuration = GlobalConfiguration.configuration;
      const hasIgdbCredentials = Boolean(
        configuration.igdbClientId && configuration.igdbClientSecret
      );

      if (configuration.rawgApiKey && !hasIgdbCredentials) {
        return this.metadataProviders.get(mediaType)?.get('RAWG');
      }
    }

    return this.metadataProviders.get(mediaType)?.values().next().value;
  }

  public details(
    mediaItem: MediaItemForProvider
  ): Promise<MediaItemForProvider> | null {
    return this.get(mediaItem.mediaType, mediaItem.source)?.details(mediaItem);
  }

  public async similar(
    mediaItem: MediaItemBase
  ): Promise<MediaItemForProvider[]> {
    const provider = this.get(mediaItem.mediaType, mediaItem.source);
    return provider ? provider.similar(mediaItem) : [];
  }

  public async cast(mediaItem: MediaItemBase): Promise<CastMember[]> {
    const provider = this.get(mediaItem.mediaType, mediaItem.source);
    return provider ? provider.cast(mediaItem) : [];
  }

  public async contentRating(mediaItem: MediaItemBase): Promise<string> {
    const provider = this.get(mediaItem.mediaType, mediaItem.source);
    return provider ? provider.contentRating(mediaItem) : '';
  }
}

export const metadataProviders = new MetadataProviders();
