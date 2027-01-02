// Site-only exhibits. Never include screenshots in a signed release or add them to a profile.
import { checkUpdates } from '../updates.mjs';
import { isStarter, releaseFile } from '../registry/listings.mjs';

const hd = {
  "id": "hd-remaster",
  "title": "Akilleez HD Remaster",
  "by": "Akilleez",
  "art": "dusk",
  "description": "See the work in progress in these paired screenshots. This demonstration is separate from the signed registry. No remaster files are available for installation.",
  "approximateGB": 80,
  "format": "tre"
};

const ship = {
  "id": "razor-crest-pob",
  "kit": "d0996909896ddf5542f1d34ff33abd7d4c024f27",
  "props": false,
  "models": {
    "near": "ship-near.json",
    "far": "ship-far.json",
    "cabin": "ship-cabin.json"
  },
  "materials": [
    {
      "name": "collar",
      "map": "ship-0.dds",
      "texture": "collar.dds",
      "emission": [
        0,
        0,
        0
      ],
      "specular": [
        0.5299199819564819,
        0.5299199819564819,
        0.5299199819564819
      ],
      "power": 30,
      "additive": false
    },
    {
      "name": "console",
      "map": "ship-1.dds",
      "texture": "console.dds",
      "emission": [
        0,
        0,
        0
      ],
      "specular": [
        0.5299199819564819,
        0.5299199819564819,
        0.5299199819564819
      ],
      "power": 30,
      "additive": false
    },
    {
      "name": "hull",
      "map": "ship-2.dds",
      "texture": "hull.dds",
      "emission": [
        0,
        0,
        0
      ],
      "specular": [
        0.5299199819564819,
        0.5299199819564819,
        0.5299199819564819
      ],
      "power": 30,
      "additive": false
    },
    {
      "name": "interior",
      "map": "ship-3.dds",
      "texture": "interior.dds",
      "emission": [
        0,
        0,
        0
      ],
      "specular": [
        0.5299199819564819,
        0.5299199819564819,
        0.5299199819564819
      ],
      "power": 30,
      "additive": false
    },
    {
      "name": "light_amber",
      "map": "ship-1.dds",
      "texture": "console.dds",
      "emission": [
        0.5154901742935181,
        0.34078431129455566,
        0.0927450954914093
      ],
      "specular": [
        0.5299199819564819,
        0.5299199819564819,
        0.5299199819564819
      ],
      "power": 30,
      "additive": false
    },
    {
      "name": "light_amber_signals",
      "map": "ship-3.dds",
      "texture": "interior.dds",
      "emission": [
        0.699999988079071,
        0.2800000011920929,
        0.05000000074505806
      ],
      "specular": [
        0.5299199819564819,
        0.5299199819564819,
        0.5299199819564819
      ],
      "power": 30,
      "additive": false
    },
    {
      "name": "light_green",
      "map": "ship-1.dds",
      "texture": "console.dds",
      "emission": [
        0.2652941048145294,
        0.4270588159561157,
        0.20058824121952057
      ],
      "specular": [
        0.5299199819564819,
        0.5299199819564819,
        0.5299199819564819
      ],
      "power": 30,
      "additive": false
    },
    {
      "name": "light_red",
      "map": "ship-1.dds",
      "texture": "console.dds",
      "emission": [
        0.43568626046180725,
        0.13372549414634705,
        0.09058823436498642
      ],
      "specular": [
        0.5299199819564819,
        0.5299199819564819,
        0.5299199819564819
      ],
      "power": 30,
      "additive": false
    },
    {
      "name": "light_warm_white",
      "map": "ship-1.dds",
      "texture": "console.dds",
      "emission": [
        0.5349019765853882,
        0.476666659116745,
        0.3601960837841034
      ],
      "specular": [
        0.5299199819564819,
        0.5299199819564819,
        0.5299199819564819
      ],
      "power": 30,
      "additive": false
    },
    {
      "name": "light_warm_work_lights",
      "map": "ship-3.dds",
      "texture": "interior.dds",
      "emission": [
        0.7200000286102295,
        0.46000000834465027,
        0.20000000298023224
      ],
      "specular": [
        0.5299199819564819,
        0.5299199819564819,
        0.5299199819564819
      ],
      "power": 30,
      "additive": false
    },
    {
      "name": "recess",
      "map": "ship-4.dds",
      "texture": "recess.dds",
      "emission": [
        0,
        0,
        0
      ],
      "specular": [
        0.5299199819564819,
        0.5299199819564819,
        0.5299199819564819
      ],
      "power": 30,
      "additive": false
    }
  ],
  "floor": [
    [
      2.25,
      0,
      -6,
      0,
      0,
      -6,
      0,
      0,
      -2.4000000953674316
    ],
    [
      2.25,
      0,
      -6,
      0,
      0,
      -2.4000000953674316,
      2.25,
      0,
      -2.4000000953674316
    ],
    [
      0,
      0,
      -6,
      -2.25,
      0,
      -6,
      -2.25,
      0,
      -2.4000000953674316
    ],
    [
      0,
      0,
      -6,
      -2.25,
      0,
      -2.4000000953674316,
      0,
      0,
      -2.4000000953674316
    ],
    [
      2.25,
      0,
      -2.4000000953674316,
      0,
      0,
      -2.4000000953674316,
      0,
      0.800000011920929,
      1.940000057220459
    ],
    [
      2.25,
      0,
      -2.4000000953674316,
      0,
      0.800000011920929,
      1.940000057220459,
      2.25,
      0.800000011920929,
      1.940000057220459
    ],
    [
      0,
      0,
      -2.4000000953674316,
      -2.25,
      0,
      -2.4000000953674316,
      -2.25,
      0,
      1.940000057220459
    ],
    [
      0,
      0,
      -2.4000000953674316,
      -2.25,
      0,
      1.940000057220459,
      0,
      0,
      1.940000057220459
    ],
    [
      2.25,
      0.800000011920929,
      1.940000057220459,
      0,
      0.800000011920929,
      1.940000057220459,
      -1.100000023841858,
      0.800000011920929,
      6
    ],
    [
      2.25,
      0.800000011920929,
      1.940000057220459,
      -1.100000023841858,
      0.800000011920929,
      6,
      2.25,
      0.800000011920929,
      6
    ],
    [
      0,
      0.800000011920929,
      1.940000057220459,
      -2.25,
      0.800000011920929,
      1.940000057220459,
      -2.25,
      0.800000011920929,
      6
    ],
    [
      0,
      0.800000011920929,
      1.940000057220459,
      -2.25,
      0.800000011920929,
      6,
      -1.100000023841858,
      0.800000011920929,
      6
    ]
  ],
  "boxes": [
    [
      2.059999942779541,
      -0.20000000298023224,
      -6.130000114440918,
      2.4200000762939453,
      3.2300000190734863,
      6.099999904632568
    ],
    [
      -2.4200000762939453,
      -0.20000000298023224,
      -6.130000114440918,
      -2.059999942779541,
      3.2300000190734863,
      6.099999904632568
    ],
    [
      -2.119999885559082,
      -0.20000000298023224,
      -6.139999866485596,
      2.119999885559082,
      3.4000000953674316,
      -5.809999942779541
    ],
    [
      -2.240000009536743,
      -0.05000000074505806,
      -5,
      -1.7000000476837158,
      1.7300000190734863,
      -4.099999904632568
    ],
    [
      -0.07000000029802322,
      -0.029999999329447746,
      -2.299999952316284,
      0.07000000029802322,
      1.6799999475479126,
      1.9800000190734863
    ],
    [
      -2.2200000286102295,
      -0.029999999329447746,
      1.9199999570846558,
      0.019999999552965164,
      1.7000000476837158,
      2.0299999713897705
    ],
    [
      -2.2200000286102295,
      0.7699999809265137,
      4.550000190734863,
      2.2200000286102295,
      2.0999999046325684,
      6.119999885559082
    ],
    [
      0.7900000214576721,
      0.7799999713897705,
      3.9200000762939453,
      1.809999942779541,
      1.7599999904632568,
      4.639999866485596
    ],
    [
      -1.809999942779541,
      0.7799999713897705,
      3.9200000762939453,
      -0.7900000214576721,
      1.7599999904632568,
      4.639999866485596
    ]
  ],
  "lights": [
    {
      "kind": "ambient",
      "diffuse": [
        0.375,
        0.39500001072883606,
        0.41999998688697815
      ],
      "specular": [
        0,
        0,
        0
      ]
    },
    {
      "kind": "parallel",
      "diffuse": [
        0.4449999928474426,
        0.42500001192092896,
        0.4050000011920929
      ],
      "specular": [
        0,
        0,
        0
      ],
      "direction": [
        0.7780289649963379,
        0.31286394596099854,
        -0.5447817444801331
      ]
    },
    {
      "kind": "parallel",
      "diffuse": [
        0.5199999809265137,
        0.5649999976158142,
        0.6050000190734863
      ],
      "specular": [
        0,
        0,
        0
      ],
      "direction": [
        -0.7428483963012695,
        -0.572875440120697,
        -0.34639590978622437
      ]
    },
    {
      "kind": "parallel",
      "diffuse": [
        0.5149999856948853,
        0.5,
        0.47999998927116394
      ],
      "specular": [
        0.2750000059604645,
        0.25999999046325684,
        0.24500000476837158
      ],
      "direction": [
        0.058647520840168,
        0.7397290468215942,
        0.6703442335128784
      ]
    },
    {
      "kind": "point",
      "diffuse": [
        0.3199999928474426,
        0.2800000011920929,
        0.23999999463558197
      ],
      "specular": [
        0,
        0,
        0
      ],
      "position": [
        0,
        3.1700000762939453,
        -3.700000047683716
      ],
      "attenuation": [
        1,
        0.3499999940395355,
        0.20000000298023224
      ]
    },
    {
      "kind": "point",
      "diffuse": [
        0.3199999928474426,
        0.2800000011920929,
        0.23999999463558197
      ],
      "specular": [
        0,
        0,
        0
      ],
      "position": [
        0,
        3.1700000762939453,
        0.4000000059604645
      ],
      "attenuation": [
        1,
        0.3499999940395355,
        0.20000000298023224
      ]
    },
    {
      "kind": "point",
      "diffuse": [
        0.3199999928474426,
        0.2800000011920929,
        0.23999999463558197
      ],
      "specular": [
        0.17000000178813934,
        0.15000000596046448,
        0.12999999523162842
      ],
      "position": [
        0,
        3.1700000762939453,
        3.299999952316284
      ],
      "attenuation": [
        1,
        0.3499999940395355,
        0.20000000298023224
      ]
    }
  ],
  "posters": {
    "hull": "ship-hull.webp",
    "cabin": "ship-cabin.webp"
  }
};

const comparisons = [
  {
    "id": "hd-remaster",
    "subjects": [
      {
        "id": "nose",
        "title": "Aft panel · Yavin IV",
        "kind": "scene",
        "original": "nose-original.jpg",
        "hd": "nose-remaster.jpg",
        "poster": "nose-remaster.jpg",
        "frame": [
          2,
          93,
          1390,
          732
        ],
        "note": "The HD version reinterprets the round marking and sharpens the panel edges. The original has reduced effects. HD uses all 31 archives. The two characters stood together in first person. Moving objects and perspective can differ.",
        "hdOffsetY": 48
      },
      {
        "id": "tracks",
        "title": "Sandcrawler · Tatooine",
        "kind": "scene",
        "original": "tracks-original.jpg",
        "hd": "tracks-remaster.jpg",
        "poster": "tracks-remaster.jpg",
        "frame": [
          2,
          93,
          1390,
          776
        ],
        "note": "Look at the tread links and access panels. The original has reduced effects. HD uses all 31 archives. The two characters stood together in first person. Moving objects and perspective can differ.",
        "hdOffsetY": 4
      },
      {
        "id": "stone-watch",
        "title": "Sacred ground · Naboo",
        "kind": "scene",
        "original": "stone-watch-original.jpg",
        "hd": "stone-watch-remaster.jpg",
        "poster": "stone-watch-remaster.jpg",
        "frame": [
          2,
          93,
          1390,
          777
        ],
        "note": "The stone blocks and swamp floor are visible through the foliage. The original has reduced effects. HD uses all 31 archives. The two characters stood together in first person. Moving objects and perspective can differ.",
        "hdOffsetY": 3
      },
      {
        "id": "plaza",
        "title": "Fountain · Theed",
        "kind": "scene",
        "original": "plaza-original.jpg",
        "hd": "plaza-remaster.jpg",
        "poster": "plaza-remaster.jpg",
        "frame": [
          2,
          93,
          1390,
          765
        ],
        "note": "The water spray comes from enabling effects. Compare the stonework along the rim. The original has reduced effects. HD uses all 31 archives. The two characters stood together in first person. Moving objects and perspective can differ.",
        "hdOffsetY": 15
      },
      {
        "id": "starfighter",
        "title": "Starfighter · Yavin IV",
        "kind": "scene",
        "original": "starfighter-original.jpg",
        "hd": "starfighter-remaster.jpg",
        "poster": "starfighter-remaster.jpg",
        "frame": [
          2,
          93,
          1390,
          768
        ],
        "note": "Look at the engine rims and the panels between them. The original has reduced effects. HD uses all 31 archives. The two characters stood together in first person. Moving objects and perspective can differ.",
        "hdOffsetY": 12
      }
    ]
  }
];

const site = {
  "mode": "catalog",
  "community": false,
  "profiles": [],
  "selected": "",
  "localIds": [],
  "localCollectionIds": [],
  "saved": [],
  "following": [],
  "seen": {
    "projects": [],
    "collections": []
  },
  "clientVersion": "0.7.0-preview.1",
  "boot": {
    "active": null,
    "pending": null,
    "previous": null,
    "mode": "none",
    "available": false,
    "reason": "Open JAFFM Outpost in the local Web Client to apply a profile."
  }
};

export function siteState(catalog, publishedFiles) {
  const state = structuredClone(site);
  const reserved = ['projects', 'collections', 'features', 'previews'].some(
    kind => catalog[kind]?.some(entry => entry.id === hd.id));
  state.catalog = structuredClone(catalog);
  // Only filter the site's display copy. Keep the verified registry and
  // creator resources intact, including any future community releases.
  const source = { publishedFiles };
  state.catalog.projects = state.catalog.projects.filter(project =>
    project.releases.some(({ manifest }) =>
      !isStarter(releaseFile(source, 'project', project.id, manifest.version))));
  state.catalog.collections = state.catalog.collections.filter(collection =>
    collection.revisions.some(({ revision }) =>
      !isStarter(releaseFile(source, 'collection', collection.id, revision))));
  if (!reserved && (state.catalog.previews?.length ?? 0) < 32) {
    state.catalog.previews = [...(state.catalog.previews ?? []), hd];
    state.localPreviews = structuredClone(comparisons);
  }
  if (catalog.features.some(item => item.id === ship.id && item.delivery?.kit === ship.kit))
    state.localShip = structuredClone(ship);
  state.feed = { configured:true, status:'current', checkedAt:null };
  state.updates = checkUpdates(state);
  return state;
}
