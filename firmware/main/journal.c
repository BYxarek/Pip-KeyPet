#include "journal.h"
#include "esp_heap_caps.h"
#include "esp_rom_crc.h"
#include <stdlib.h>
#include <string.h>

typedef struct {
    uint32_t seq;
    uint8_t data[16];
    uint32_t reserved[2];
    uint32_t crc;
} slot_t;

#define PER_SECTOR (JOURNAL_SECTOR / sizeof(slot_t))
_Static_assert(sizeof(slot_t) == 32, "journal slot alignment");

static bool valid(const slot_t *s)
{
    return s->reserved[0] == 0 && s->reserved[1] == 0 &&
           s->crc == esp_rom_crc32_le(0, (const uint8_t *)s, offsetof(slot_t, crc));
}

esp_err_t journal_load(journal_t *j, journal_row_fn visit, void *arg)
{
    if (!j->part) return ESP_ERR_NOT_FOUND;
    size_t bytes = j->sectors * JOURNAL_SECTOR, count = bytes / sizeof(slot_t);
    slot_t *all = heap_caps_malloc(bytes, MALLOC_CAP_SPIRAM);
    if (!all) return ESP_ERR_NO_MEM;
    esp_err_t err = esp_partition_read(j->part, j->base, all, bytes);
    if (err == ESP_OK) {
        size_t newest = count;
        for (size_t i = 0; i < count; i++) {
            if (valid(&all[i]) && (newest == count || (int32_t)(all[i].seq - all[newest].seq) > 0)) newest = i;
        }
        j->seq = newest == count ? 0 : all[newest].seq + 1;
        j->next = newest == count ? 0 : (newest + 1) % count;
        j->ready = true;
        if (visit && newest != count) {
            for (size_t k = 0; k < count; k++) {
                const slot_t *s = &all[(j->next + k) % count];
                if (valid(s)) visit(s->data, arg);
            }
        }
    }
    free(all);
    return err;
}

esp_err_t journal_append(journal_t *j, const void *row)
{
    if (!j->ready) return ESP_ERR_INVALID_STATE;
    size_t count = j->sectors * PER_SECTOR;
    for (size_t i = 0; i < PER_SECTOR + 1; i++) {
        size_t offset = j->base + j->next * sizeof(slot_t);
        esp_err_t err;
        if (j->next % PER_SECTOR == 0) {
            err = esp_partition_erase_range(j->part, offset, JOURNAL_SECTOR);
            if (err != ESP_OK) return err;
        } else {
            slot_t existing;
            err = esp_partition_read(j->part, offset, &existing, sizeof existing);
            if (err != ESP_OK) return err;
            const uint8_t *bytes = (const uint8_t *)&existing;
            size_t k = 0;
            while (k < sizeof existing && bytes[k] == 0xff) k++;
            if (k != sizeof existing) {
                j->next = (j->next + 1) % count;
                continue;
            }
        }
        slot_t s = {.seq = j->seq};
        memcpy(s.data, row, sizeof s.data);
        s.crc = esp_rom_crc32_le(0, (const uint8_t *)&s, offsetof(slot_t, crc));
        err = esp_partition_write(j->part, offset, &s, sizeof s);
        if (err == ESP_OK) {
            j->seq++;
            j->next = (j->next + 1) % count;
        }
        return err;
    }
    return ESP_ERR_INVALID_STATE;
}

esp_err_t journal_clear(journal_t *j)
{
    if (!j->ready) return ESP_ERR_INVALID_STATE;
    esp_err_t err = esp_partition_erase_range(j->part, j->base, j->sectors * JOURNAL_SECTOR);
    if (err == ESP_OK) j->next = 0;
    return err;
}
