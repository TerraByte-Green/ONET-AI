# Phase 13: State unemployment source
Goal: Add state employment and unemployment rates, since OEWS has neither.
## Stories
- [ ] S1: User confirms the source (candidate to verify: BLS LAUS state annual averages) and which rates to show (unemployment rate, employment-population ratio, labor force participation) | Done when: file is in ref/ and its year and definitions are documented.
- [ ] S2: Schema, CSV build and load | Done when: migration and loader run on push and rates are queryable by state FIPS.
- [ ] S3: Add rates to the state tooltip and state profile | Done when: rates show with their year and source label.
