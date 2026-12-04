#pragma once
#include "esp_partition.h"

#define JOURNAL_SECTOR 4096
typedef struct {
    const esp_partition_t *part;
    size_t base, sectors, next;
    uint32_t seq;
    bool ready;
} journal_t;

typedef void (*journal_row_fn)(const void *data, void *arg);
esp_err_t journal_load(journal_t *j, journal_row_fn visit, void *arg);
esp_err_t journal_append(journal_t *j, const void *row);
esp_err_t journal_clear(journal_t *j);
