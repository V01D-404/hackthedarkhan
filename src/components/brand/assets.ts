// Supplied raster assets (04_BRAND/assets). Never redrawn, recoloured, rotated or stretched:
// width/height always keep the source aspect ratio.
export const ASSETS = {
  mark: { src: '/brand/mark_transparent_derived.webp', w: 536, h: 522 },
  mascot: { src: '/brand/mascot_transparent_derived.webp', w: 641, h: 936 },
  markMascot: { src: '/brand/01_mark_mascot_original.webp', w: 1536, h: 1024 },
  posters: { src: '/brand/02_poster_series_original.webp', w: 1536, h: 1024 },
  campaign: { src: '/brand/03_merch_campaign_original.webp', w: 1536, h: 1024 },
  proposal: { src: '/brand/04_one_page_project_proposal.webp', w: 1024, h: 1536 },
  shirt: { src: '/brand/shirt_reference.webp', w: 768, h: 512 },
  toteCap: { src: '/brand/tote_cap_reference.webp', w: 768, h: 512 },
  badges: { src: '/brand/badges_sticker_reference.webp', w: 768, h: 512 },
  stage: { src: '/brand/stage_reference.webp', w: 768, h: 512 },
} as const;
