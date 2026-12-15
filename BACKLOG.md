# Gridiron Guide backlog

[GG Next on GitHub](https://github.com/goosetickler/gridiron-guide-next) · [Mobile preview](https://goosetickler.github.io/gridiron-guide-next/) · [App Store](https://apps.apple.com/us/app/gridiron-guide/id6808693433) · [Support](https://goosetickler.github.io/support/)

Last reviewed December 14, 2026 · Released 1.0.7 multisport · Proposed next release 1.0.8

**Current priorities are reliability and sustainable revenue.** Keep the existing Watch experience fast. Validate replacement feeds in GG Next before changing the shipping app.

[Next up](#next-up) · [Bugs](#bugs-and-reliability) · [Data](#data-sources) · [Revenue](#monetization) · [Regions](#broadcast-regions) · [Languages](#localization) · [Growth](#store-and-growth) · [Later](#later)

## Next up

| Order | Item | Next action |
|---|---|---|
| 1 | BUG-01 | Check the possession line during a live NFL game on mobile. |
| 2 | DATA-01 | Document permissions for existing feeds, artwork and new data sources. |
| 3 | REV-01 | Choose the free and paid feature split and protect existing purchases. |
| 4 | REV-03 | Prepare the publisher website and request approval for in-app referrals. |
| 5 | DATA-02 | Compare completed-game fantasy scoring in GG Next. |
| 6 | LOC-01 | Verify the Mexico storefront and prepare Spanish listing copy. |

**How to update:** Edit this file on [GitHub main](https://github.com/goosetickler/gridiron-guide-next/edit/main/BACKLOG.md), the source of truth. Keep IDs stable. Change the status as work moves from Ready to Testing or Blocked. Check the box when the acceptance test passes and add a commit, issue or release link. Refresh the date and next actions. Keep keys, private agreements and customer information out of this public file.

## Bugs and reliability

- [ ] **BUG-01 · Testing · NFL possession line.** [Deployed to GG Next](https://github.com/goosetickler/gridiron-guide-next/commit/1dd8786547b13f15e3b234f068e3c40190166373). Simulated plays passed. Verify both directions, turnovers, midfield, goal-to-go, halftime, missing data and final status against a live game. Check sliding and Reduce Motion without changing card height. Keep the compact line and existing expanded player stats.
- [ ] **BUG-02 · Ready · Local NFL coverage.** Check San Diego ZIP 92110 and a second market against confirmed CBS/FOX early and late windows. Test flexed kickoffs, Sunday Ticket eligibility, stale data and a genuinely empty Local tab.
- [ ] **BUG-03 · Ready · Provider and radio links.** Test installed app and web fallback for each provider. Verify a PFL card stays on PFL, UFC main-card times are distinguished from prelims, and missing events never open an unrelated fight.
- [ ] **BUG-04 · Ready · Regression checks.** On small and large iPhones, test clean install, cached launch, airplane mode, partial refresh and reconnection. Verify no flash, clipping or scroll jumps on live and collapsed results cards. Recheck favorites, dropdowns, counts and the current-week marker.
- [ ] **BUG-05 · Ready · Data freshness.** Report each scheduled feed's last successful update. Simulate an empty or malformed response and preserve the last valid schedule. Verify the next successful refresh clears the warning.

## Data sources

### Candidate register

These are research findings, not production approvals. Record dataset-specific rights, attribution and limitations before release.

| Source | Intended use | Remaining question |
|---|---|---|
| ESPN scoreboard, summary and teams | Current schedules, broadcasts, live situation and player stats | [Terms](https://support.espn.com/hc/en-us/articles/360035445091-Terms-of-Use) and commercial authorization need review. Regional parameters returned US networks in tests. |
| [nflverse releases](https://github.com/nflverse/nflverse-data/releases) | Completed games, weekly rosters, player stats, snaps, injuries, depth charts | Check [licenses](https://github.com/nflverse), upstream sources, attribution and [update timing](https://nflreadr.nflverse.com/articles/nflverse_data_schedule.html). Use stats_player, not the legacy player_stats release. |
| [BALLDONTLIE NFL](https://nfl.balldontlie.io/) | Free game scores and schedule, possible paid live stats | Test latency, rate limits and clock. No documented broadcast field. Review [terms](https://www.balldontlie.io/terms) before serving cached data. |
| [TheSportsDB](https://www.thesportsdb.com/docs_terms_of_use.php) | Multisport and broadcast candidate | Test production coverage for all three regions before subscribing. Check artwork separately. |
| [UFCalendar](https://www.ufcalendar.com/developers/terms) | MMA schedule comparison | Keep validation separate from redistribution. Confirm dates, quota and permitted display. |
| [Sleeper](https://docs.sleeper.com/) | Trending adds, drops and possible league sync | Commercial approval pending. No production dependency yet. |
| [TV Media](https://developer.tvmedia.ca/tos) and [Gracenote](https://developer.tmsapi.com/docs/data_v1_1/International_lineups) | Licensed regional TV listings | Compare territory coverage, pricing, cache limits, attribution and display rights. |

- [ ] **DATA-01 · Ready · Rights inventory.** For each sport, record the source, permission evidence, commercial and regional scope, caching, redistribution, artwork and attribution. Include local coverage, waivers, radio and embedded schedules. Record unresolved items and a fallback. Keep signed agreements private. Review [Apple 5.2.2](https://developer.apple.com/app-store/review/guidelines/#intellectual-property).
- [ ] **DATA-02 · Ready · Fantasy prototype.** Generate one week locally from nflverse. Use stable player and game IDs and normalize LA/LAR and WAS/WSH. Compare QB, RB, WR, TE and K across Standard, Half PPR and Full PPR with existing cards. Explain every scoring difference before switching. Test stat corrections and offline cache.
- [ ] **DATA-03 · Ready · Live scoreboard comparison.** Compare BALLDONTLIE and the current feed during a full game. Measure scoring delay, kickoff changes, period, clock, possession and final corrections. Determine whether shared caching fits the request budget. Keep credentials off devices and out of public JSON.
- [ ] **DATA-04 · Blocked by DATA-01–03 · Migration.** Separate schedules, TV listings, live scores and player stats. Preserve reminders, widgets, favorites and game IDs. Test a rollback in GG Next. Keep live fantasy separate until a timely authorized feed is available.
- [ ] **DATA-05 · Later · Waivers.** Evaluate targets, snap share, injuries and depth-chart changes. Label estimates clearly and show ownership only when supported by actual data.

**Baseline from December 14:** 207 completed regular-season games had player stats and snaps. All 279 positive-scoring Week 14 performances tested matched roster IDs. Across 4,076 positive performances, 632 differed from the default nflverse PPR total. Preserve the app's scoring, especially kickers and fumble rules, unless deliberately changed. These were formula comparisons, not a live ESPN parity test.

## Monetization

- [ ] **REV-01 · Decision · Pricing.** Compare the temporary free week against paid downloads by country. Decide whether to stay free, offer optional tips, or add Plus. Define existing customer entitlements, including acquisitions during free promotions. Keep previously purchased functionality available.
- [ ] **REV-02 · After REV-01 · Tip jar.** Prototype optional StoreKit consumables in Settings. Test localized prices, purchase, cancellation, pending payment and failure. Tips grant no features. No prompts over live games.
- [ ] **REV-03 · Ready · Affiliate eligibility.** Prepare a product page and verified publisher property. Prioritize [Paramount+](https://www.paramountplus.com/affiliate-faq/) and [Fubo](https://www.fubo.tv/stream/affiliate/), then [Sling](https://www.sling.com/deals/partner/affiliate). Confirm iOS placements, territory, tracking and qualifying events in writing. Investigate DAZN and ViX for regional expansion.
- [ ] **REV-04 · Blocked by partner approval · Provider offers.** Preserve direct Watch links for subscribers. Separate optional View Plans links, disclose commissions nearby, verify tracking and privacy requirements by storefront, and update support and privacy copy before launch.
- [ ] **REV-05 · After DATA-01 and REV-01 · Plus.** Evaluate premium analytics, custom alerts and personalization against ongoing data costs. Test StoreKit purchase, restore, offline entitlements and upgrades from paid builds. No paywall until feature rights and prior purchaser access are settled.

## Broadcast regions

- [ ] **REG-01 · Ready · Regional settings design.** Choose US, Canada or Mexico independently of language and time zone. Default from device region where supported, allow a saved override and keep US ZIP, DIRECTV and Sunday Ticket controls US-only. Show unavailable coverage honestly.
- [ ] **CA-01 · Research · Canadian NFL.** Compare [TSN/CTV assignments](https://www.tsn.ca/nfl/article/nfl-on-tsnctv-broadcast-schedule-2/), RDS and DAZN against a licensed sample. Verify regional Sunday windows and national broadcasts. Obtain reuse permission before automation.
- [ ] **CA-02 · Research · Canadian NHL.** Validate national and regional channels, provincial restrictions and blackouts. Review the [Canadian NHL calendar](https://github.com/kkuepper/nhl-calendar) as a reference. Resolve source rights before importing.
- [ ] **MX-01 · Research · Mexican NFL.** Verify game-level ESPN México, Disney+, DAZN, Canal 5, TUDN, ViX and radio assignments against [NFL México](https://www.nfl.com/international/ways-to-watch/mexico) and team guides. Distinguish full games from highlights and alternate broadcasts.
- [ ] **REG-02 · Blocked by source clearance · Regional feeds.** Match games by stable ID, teams and kickoff. Test flex scheduling, stale listings, missing coverage and region switching. Prevent US provider fallback in Canada and Mexico. Use a controlled backend if redistribution is restricted.
- [ ] **REG-03 · Later · Other sports.** Validate NBA, soccer, racing, tennis and MMA by territory before enabling regional recommendations. Evaluate Liga MX separately.

## Localization

- [ ] **LOC-01 · Ready · Mexico storefront.** Mexico was enabled in App Store Connect. Verify public availability and pricing. Draft es-MX metadata, keywords, screenshots and support text. Clearly describe US broadcast limitations and actual interface languages.
- [ ] **LOC-02 · Ready · Translation foundation.** Extract interface strings, accessibility labels, errors, notification copy and widget strings. Use locale-aware dates, plurals and times. Keep kickoff times tied to the viewer's time zone.
- [ ] **LOC-03 · After LOC-02 · Spanish for Mexico.** Review translations with a fluent speaker. Test long labels on small devices, Spanish with US listings, English with Mexican listings and switching languages without losing favorites.
- [ ] **LOC-04 · Later · Canada.** Review Canadian English and French Canadian needs for listings, support, privacy, notifications and interface. Confirm applicable requirements before rollout.

## Store and growth

- [ ] **STORE-01 · Ready · Discoverability.** Check native App Store searches in each enabled storefront using the exact name and developer. Record country, device, query and date. US search API returned the app first, but native search remains unconfirmed.
- [ ] **STORE-02 · Ready · Artwork.** Preview search and header assets in App Store Connect across device crops. Check localized text and keep screenshots consistent with shipping features.
- [ ] **STORE-03 · Before each release · Release checklist.** Verify support links, attribution, privacy disclosures, payment behavior, regional accuracy and regression checks. Record build number and release notes.

## Later

- [ ] **FUT-01** · Scoring summaries, win probability, red zone alerts, Game Watch and play-by-play if live rights and performance allow.
- [ ] **FUT-02** · Personalized fantasy, player tracking, advanced analytics, widgets, Live Activities and Apple Watch.
- [ ] **FUT-03** · Evaluate MLB for spring 2027 and further broadcast regions after North American validation.

**On hold:** NordVPN outreach, detailed drive graphics and run/pass tiles. Keep the expanded card focused on player stats.
