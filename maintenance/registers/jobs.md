# Job register
Every scheduled job, including the kit's own checks and the watchdog. Each job writes a start and a finish record to the runs table.

| Job | Schedule | Must finish by | Max run time | Records expected per run | Safe to run twice? |
| --- | --- | --- | --- | --- | --- |
| maintenance-daily | daily 07:00 | 07:30 | 15 min | n/a | yes |
| maintenance-weekly | weekly | | | n/a | yes |
| maintenance-monthly | monthly | | | n/a | yes |
| maintenance-quarterly | quarterly | | | n/a | yes |
