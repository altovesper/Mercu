# ERD Mercu

Postgres untuk aplikasi. Data mentah besar (grid prakiraan) disimpan sebagai Parquet dan dianalisis lewat DuckDB; yang masuk Postgres hanya nilai per pelabuhan per jam.

Konvensi: tabel jamak `snake_case`, `id uuid` (v7), `created_at` di semua tabel, status sebagai enum. Data prakiraan dan penilaian bersifat tambah-saja: prakiraan baru adalah baris baru dengan `run_id` baru, tidak pernah menimpa.

```mermaid
erDiagram
    regions ||--o{ ports : contains
    ports ||--o{ port_forecasts : "forecast at"
    forecast_runs ||--o{ port_forecasts : produces
    model_versions ||--o{ forecast_runs : "corrected by"
    boat_classes ||--o{ thresholds : defines
    port_forecasts ||--o{ risk_assessments : "assessed as"
    boat_classes ||--o{ risk_assessments : "for"
    risk_assessments ||--o{ risk_reasons : explains
    forecast_runs ||--o{ safe_windows : yields
    ports ||--o{ safe_windows : at
    boat_classes ||--o{ safe_windows : for
    ports ||--o{ observations : "truth at"
    model_versions ||--o{ evaluations : measured
    ports ||--o{ official_warnings : "covered by"
    regions ||--o{ official_warnings : issues
    incidents }o--|| ports : "nearest"
    incidents ||--o{ incident_checks : "checked against"
    model_versions ||--o{ incident_checks : by
    fisher_groups ||--o{ fishers : has
    ports ||--o{ fisher_groups : based
    fishers ||--o{ boats : owns
    boat_classes ||--o{ boats : "is"
    boats ||--o{ trips : makes
    trips ||--o{ trip_events : logs
    fishers ||--o{ family_links : shares

    regions {
        uuid id PK
        text bmkg_area_code
        text name "Perairan selatan Jawa Barat"
        timestamptz created_at
    }
    ports {
        uuid id PK
        uuid region_id FK
        text name "PPN Pelabuhanratu"
        numeric lat
        numeric lon
        numeric forecast_lat "2-5 km offshore"
        numeric forecast_lon
        int coast_bearing_deg
        text timezone "Asia/Jakarta"
        timestamptz created_at
    }
    boat_classes {
        uuid id PK
        text code "jukung | motor_5gt | motor_10gt"
        text name
        numeric max_gt
        timestamptz created_at
    }
    thresholds {
        uuid id PK
        uuid boat_class_id FK
        numeric wave_hs_m "1.25 for jukung"
        numeric wind_kt "15 for jukung"
        text source "BMKG advisory"
        date valid_from
        timestamptz created_at
    }
    model_versions {
        uuid id PK
        text version
        text algorithm "lgbm_quantile+isotonic"
        bytea artifact_sha256
        date train_start
        date train_end
        timestamptz trained_at
    }
    forecast_runs {
        uuid id PK
        uuid model_version_id FK
        text source "open-meteo"
        timestamptz issued_at
        run_status status "fetched | corrected | assessed | failed"
        timestamptz created_at
    }
    port_forecasts {
        uuid id PK
        uuid run_id FK
        uuid port_id FK
        timestamptz valid_at
        int lead_hours
        numeric hs_raw_m
        numeric hs_p10_m
        numeric hs_p50_m
        numeric hs_p90_m
        numeric wave_period_s
        int wave_dir_deg
        numeric wind_raw_kt
        numeric wind_p50_kt
        numeric wind_p90_kt
        int wind_dir_deg
    }
    risk_assessments {
        uuid id PK
        uuid port_forecast_id FK
        uuid boat_class_id FK
        numeric p_wave_exceed
        numeric p_wind_exceed
        numeric p_danger
        risk_level level "safe | caution | danger"
        boolean overridden_by_warning
    }
    risk_reasons {
        uuid id PK
        uuid risk_assessment_id FK
        text feature "wind_kt"
        numeric contribution
        text sentence "Angin naik ke 18 knot dari barat daya"
    }
    safe_windows {
        uuid id PK
        uuid run_id FK
        uuid port_id FK
        uuid boat_class_id FK
        timestamptz depart_from
        timestamptz depart_until
        timestamptz return_before
        numeric max_p_danger
    }
    observations {
        uuid id PK
        uuid port_id FK
        timestamptz valid_at
        numeric hs_m
        numeric wind_kt
        text source "reanalysis"
    }
    evaluations {
        uuid id PK
        uuid model_version_id FK
        int lead_hours
        numeric crps
        numeric brier
        numeric baseline_crps
        text season "barat | timur | peralihan"
        timestamptz created_at
    }
    official_warnings {
        uuid id PK
        uuid region_id FK
        timestamptz valid_from
        timestamptz valid_until
        text level "BMKG category"
        text summary
        text source_url
        timestamptz created_at
    }
    incidents {
        uuid id PK
        uuid nearest_port_id FK
        date occurred_on
        text waters
        text boat_description
        int people_missing
        text source_url
        timestamptz created_at
    }
    incident_checks {
        uuid id PK
        uuid incident_id FK
        uuid model_version_id FK
        risk_level predicted_level
        numeric predicted_p_danger
        text note
    }
    fisher_groups {
        uuid id PK
        uuid port_id FK
        text name "KUB Mina Sejahtera"
        timestamptz created_at
    }
    fishers {
        uuid id PK
        uuid group_id FK
        text nickname "Pak Darto"
        timestamptz created_at
    }
    boats {
        uuid id PK
        uuid fisher_id FK
        uuid boat_class_id FK
        text hull_mark "PR-0213"
        timestamptz created_at
    }
    trips {
        uuid id PK
        uuid boat_id FK
        timestamptz departed_at
        timestamptz planned_return_at
        timestamptz returned_at
        trip_status status "at_sea | returned | overdue | resolved"
        timestamptz created_at
    }
    trip_events {
        uuid id PK
        uuid trip_id FK
        trip_status from_status
        trip_status to_status
        text reason
        timestamptz created_at
    }
    family_links {
        uuid id PK
        uuid fisher_id FK
        text token_hash
        timestamptz revoked_at
        timestamptz created_at
    }
```

## Aturan integritas

- `port_forecasts` unik pada (`run_id`, `port_id`, `valid_at`); `lead_hours` = selisih `valid_at` dan `forecast_runs.issued_at`, dicek trigger.
- `hs_p10_m ≤ hs_p50_m ≤ hs_p90_m` (CHECK). Model kuantil yang menghasilkan urutan silang diurutkan ulang sebelum disimpan.
- Semua peluang di `risk_assessments` berada di [0, 1] (CHECK).
- Bila ada `official_warnings` yang aktif untuk wilayah dan jamnya, `level` minimal `caution` dan `overridden_by_warning = true`.
- `thresholds` tidak diedit; perubahan ambang = baris baru dengan `valid_from` baru.
- `trips.status` hanya berubah lewat fungsi yang sekaligus menulis `trip_events`.
- `incidents.source_url` wajib; kejadian tanpa sumber tidak dipakai di evaluasi.
- `family_links` menyimpan hash token, bukan token; tautan bisa dicabut.
