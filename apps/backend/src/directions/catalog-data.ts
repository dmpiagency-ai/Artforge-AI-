import {
  type CreativeDirectionCardDTO,
  CreativeDirectionCardDTOSchema
} from "@artforge/shared";

const RAW_PUBLIC_CREATIVE_DIRECTION_CARDS: readonly CreativeDirectionCardDTO[] = [
  {
    id: "CINEMATIC_PRODUCT_FILM",
    slug: "cinematic-product-film",
    version: "1.0.0",
    status: "ACTIVE",
    displayOrder: 1,
    category: "Video Production",
    title: "Cinematic Product Film",
    tagline: "Luxury commercial cinematography from a single product photo",
    shortDescription:
      "Transforms static product shots into 6-15s studio commercials with macro lighting, motivated camera motion, and curated score.",
    badgeLabels: ["6-15s Video", "Hero Stills", "Macro Lighting"],
    heroCoverImage: {
      url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/cinematic-product-film/cover-v1.webp",
      width: 1920,
      height: 1080,
      blurhash: "L6PZfSi_.AyE_3t7t7R**0o#DgR4",
      alt: "Luxury glass bottle illuminated with rim lighting on dark basalt"
    },
    heroHoverVideoUrl:
      "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/cinematic-product-film/hover-v1.mp4",
    visualExamples: [
      {
        exampleId: "ex-cinematic-01",
        title: "Obsidian Serum Macro Commercial",
        productCategory: "Luxury Skincare",
        aspectRatio: "16:9",
        beforeImage: {
          url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/cinematic-product-film/ex1-before.webp",
          width: 1080,
          height: 1080,
          blurhash: "LKO2?U%2Tw=w]~RBVZRi};RPxuwH",
          alt: "Unretouched countertop smartphone photo of skincare bottle"
        },
        afterImage: {
          url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/cinematic-product-film/ex1-after.webp",
          width: 1920,
          height: 1080,
          blurhash: "L46*l000~q00_39F-;M{00Rj00M{",
          alt: "Studio commercial frame with warm caustic rim highlights"
        },
        previewVideo: {
          mp4Url:
            "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/cinematic-product-film/ex1-loop.mp4",
          posterUrl:
            "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/cinematic-product-film/ex1-after.webp",
          durationSeconds: 10
        },
        transformationSummary:
          "Phone snapshot -> 10s macro caustic commercial film"
      }
    ],
    deliverableModalities: ["CINEMATIC_VIDEO", "STATIC_GRAPHIC"],
    supportedAspectRatios: ["16:9", "9:16", "1:1"],
    defaultAspectRatio: "16:9",
    optionalInputsConfig: {
      supportsBrandPalette: true,
      supportsLogoUpload: true,
      supportsOfferCopy: false,
      offerCopyRecommended: false,
      supportsStoryPremiseHint: true
    },
    resourceProfile: {
      complexityTier: "CINEMATIC_VIDEO",
      includesVideo: true,
      supportsOptionalVoiceover: false
    },
    estimatedDurationSeconds: {
      p50: 75,
      p90: 130
    }
  },
  {
    id: "CORPORATE_CREATIVE_ADS",
    slug: "corporate-creative-ads",
    version: "1.0.0",
    status: "ACTIVE",
    displayOrder: 2,
    category: "Brand Advertising",
    title: "Corporate Creative Ads",
    tagline: "Swiss-grid brand discipline with vector SVG and motion spots",
    shortDescription:
      "Produces authoritative enterprise and premium consumer campaigns with strict brand alignment, editable SVG layers, and motion spots.",
    badgeLabels: ["Key Visual", "Editable SVG", "6-10s Spot"],
    heroCoverImage: {
      url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/corporate-creative-ads/cover-v1.webp",
      width: 1600,
      height: 1600,
      blurhash: "L5H2EC=PM+yV0g-mq.wG9c010J}I",
      alt: "Minimalist hardware product centered in a Swiss typographic grid"
    },
    heroHoverVideoUrl:
      "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/corporate-creative-ads/hover-v1.mp4",
    visualExamples: [
      {
        exampleId: "ex-corporate-01",
        title: "Enterprise Hardware Launch Grid",
        productCategory: "Tech Hardware",
        aspectRatio: "1:1",
        beforeImage: {
          url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/corporate-creative-ads/ex1-before.webp",
          width: 1200,
          height: 1200,
          blurhash: "L9Q0g[~q00IU00-;M{of00ayofj[",
          alt: "Plain white-background product render"
        },
        afterImage: {
          url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/corporate-creative-ads/ex1-after.webp",
          width: 1600,
          height: 1600,
          blurhash: "L24U|i9F00~q-;ofayay00RjM{of",
          alt: "Structured corporate grid campaign with crisp typography"
        },
        previewVideo: null,
        transformationSummary:
          "Studio render -> Swiss-grid key visual + SVG + motion spot"
      }
    ],
    deliverableModalities: ["STATIC_GRAPHIC", "VECTOR_SVG", "ANIMATED_AD"],
    supportedAspectRatios: ["1:1", "4:5", "16:9"],
    defaultAspectRatio: "1:1",
    optionalInputsConfig: {
      supportsBrandPalette: true,
      supportsLogoUpload: true,
      supportsOfferCopy: true,
      offerCopyRecommended: true,
      supportsStoryPremiseHint: false
    },
    resourceProfile: {
      complexityTier: "ANIMATED_CAMPAIGN",
      includesVideo: true,
      supportsOptionalVoiceover: false
    },
    estimatedDurationSeconds: {
      p50: 42,
      p90: 85
    }
  },
  {
    id: "PERFORMANCE_MARKETING",
    slug: "performance-marketing",
    version: "1.0.0",
    status: "ACTIVE",
    displayOrder: 3,
    category: "Conversion & Growth",
    title: "Performance Marketing",
    tagline: "Multi-angle paid social variations built for scroll-stop conversion",
    shortDescription:
      "Generates three distinct commercial hook angles with crisp benefit callouts, high-contrast CTAs, and social ad copy packs.",
    badgeLabels: ["3 Ad Variations", "Copy Matrix", "High Contrast"],
    heroCoverImage: {
      url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/performance-marketing/cover-v1.webp",
      width: 1440,
      height: 1800,
      blurhash: "L8G*#u~q009F-;M{ofRj00IUM{t7",
      alt: "Three-angle performance ad showcase with benefit badges and CTA"
    },
    heroHoverVideoUrl: null,
    visualExamples: [
      {
        exampleId: "ex-perf-01",
        title: "3-Angle Social Conversion Pack",
        productCategory: "D2C Beverage",
        aspectRatio: "4:5",
        beforeImage: {
          url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/performance-marketing/ex1-before.webp",
          width: 1080,
          height: 1350,
          blurhash: "L5Q0g[~q00IU00-;M{of00ayofj[",
          alt: "Cluttered low-contrast static ad"
        },
        afterImage: {
          url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/performance-marketing/ex1-after.webp",
          width: 1440,
          height: 1800,
          blurhash: "L79a7Q~q00M{00RjM{t700ofWBj[",
          alt: "High-contrast problem-solution paid social variation"
        },
        previewVideo: null,
        transformationSummary:
          "Weak ad -> 3 distinct commercial angle creatives + copy pack"
      }
    ],
    deliverableModalities: ["VARIATION_SET", "STATIC_GRAPHIC", "VECTOR_SVG"],
    supportedAspectRatios: ["4:5", "9:16", "1:1"],
    defaultAspectRatio: "4:5",
    optionalInputsConfig: {
      supportsBrandPalette: true,
      supportsLogoUpload: true,
      supportsOfferCopy: true,
      offerCopyRecommended: true,
      supportsStoryPremiseHint: false
    },
    resourceProfile: {
      complexityTier: "MULTI_VARIANT_CAMPAIGN",
      includesVideo: false,
      supportsOptionalVoiceover: false
    },
    estimatedDurationSeconds: {
      p50: 24,
      p90: 35
    }
  },
  {
    id: "MICRO_DRAMA_PRODUCT_STORY",
    slug: "micro-drama-product-story",
    version: "1.0.0",
    status: "ACTIVE",
    displayOrder: 4,
    category: "Narrative Storytelling",
    title: "Micro-Drama Product Story",
    tagline: "Character-driven 15-30s narrative short film with storyboard pack",
    shortDescription:
      "Weaves your product organically into a multi-shot human story complete with script, sequential storyboard frames, and scored MP4.",
    badgeLabels: ["15-30s Film", "Storyboard", "Script & Audio"],
    heroCoverImage: {
      url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/micro-drama-product-story/cover-v1.webp",
      width: 1080,
      height: 1920,
      blurhash: "L35qO@~q009F-;M{ofRj00IUM{t7",
      alt: "Warm narrative film frame with character holding consumer product"
    },
    heroHoverVideoUrl:
      "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/micro-drama-product-story/hover-v1.mp4",
    visualExamples: [
      {
        exampleId: "ex-drama-01",
        title: "Late-Night Studio Reset Story",
        productCategory: "Consumer Wellness",
        aspectRatio: "9:16",
        beforeImage: {
          url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/micro-drama-product-story/ex1-before.webp",
          width: 1080,
          height: 1080,
          blurhash: "LKO2?U%2Tw=w]~RBVZRi};RPxuwH",
          alt: "Standalone consumer product photograph"
        },
        afterImage: {
          url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/micro-drama-product-story/ex1-after.webp",
          width: 1080,
          height: 1920,
          blurhash: "L46*l000~q00_39F-;M{00Rj00M{",
          alt: "Cinematic 5-shot narrative micro-drama frame"
        },
        previewVideo: {
          mp4Url:
            "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/micro-drama-product-story/ex1-loop.mp4",
          posterUrl:
            "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/micro-drama-product-story/ex1-after.webp",
          durationSeconds: 20
        },
        transformationSummary:
          "Product photo -> 20s character micro-drama + storyboard"
      }
    ],
    deliverableModalities: ["CINEMATIC_VIDEO", "STORYBOARD_PACK"],
    supportedAspectRatios: ["9:16", "16:9"],
    defaultAspectRatio: "9:16",
    optionalInputsConfig: {
      supportsBrandPalette: true,
      supportsLogoUpload: true,
      supportsOfferCopy: false,
      offerCopyRecommended: false,
      supportsStoryPremiseHint: true
    },
    resourceProfile: {
      complexityTier: "NARRATIVE_STORY_VIDEO",
      includesVideo: true,
      supportsOptionalVoiceover: true
    },
    estimatedDurationSeconds: {
      p50: 95,
      p90: 140
    }
  },
  {
    id: "ARTISTIC_GRAPHIC_DESIGN",
    slug: "artistic-graphic-design",
    version: "1.0.0",
    status: "ACTIVE",
    displayOrder: 5,
    category: "Editorial & Poster Art",
    title: "Artistic Graphic Design",
    tagline: "Gallery-grade 4K editorial posters with layered SVG typography",
    shortDescription:
      "Elevates raw product images or concept art into layered editorial posters with expressive display typography and 4K raster output.",
    badgeLabels: ["4K Poster", "Layered SVG", "Editorial Type"],
    heroCoverImage: {
      url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/artistic-graphic-design/cover-v1.webp",
      width: 1600,
      height: 2400,
      blurhash: "L56Q]r~q009F-;M{ofRj00IUM{t7",
      alt: "Editorial 2:3 poster with monumental overlapping display typography"
    },
    heroHoverVideoUrl: null,
    visualExamples: [
      {
        exampleId: "ex-artistic-01",
        title: "Monolith Editorial Exhibition Poster",
        productCategory: "Artisan Fragrance",
        aspectRatio: "2:3",
        beforeImage: {
          url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/artistic-graphic-design/ex1-before.webp",
          width: 1080,
          height: 1080,
          blurhash: "L9Q0g[~q00IU00-;M{of00ayofj[",
          alt: "Raw studio snapshot of fragrance bottle"
        },
        afterImage: {
          url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/artistic-graphic-design/ex1-after.webp",
          width: 1600,
          height: 2400,
          blurhash: "L24U|i9F00~q-;ofayay00RjM{of",
          alt: "Layered Z-depth editorial graphic poster"
        },
        previewVideo: null,
        transformationSummary:
          "Raw shot -> 4K Z-layered editorial poster + SVG"
      }
    ],
    deliverableModalities: ["STATIC_GRAPHIC", "VECTOR_SVG"],
    supportedAspectRatios: ["2:3", "4:5", "1:1"],
    defaultAspectRatio: "2:3",
    optionalInputsConfig: {
      supportsBrandPalette: true,
      supportsLogoUpload: true,
      supportsOfferCopy: true,
      offerCopyRecommended: false,
      supportsStoryPremiseHint: false
    },
    resourceProfile: {
      complexityTier: "STANDARD_GRAPHIC",
      includesVideo: false,
      supportsOptionalVoiceover: false
    },
    estimatedDurationSeconds: {
      p50: 22,
      p90: 34
    }
  }
];

export const PUBLIC_CREATIVE_DIRECTION_CARDS: readonly CreativeDirectionCardDTO[] =
  RAW_PUBLIC_CREATIVE_DIRECTION_CARDS.map((card) =>
    CreativeDirectionCardDTOSchema.parse(card)
  );
