import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  pertemuan: defineTable({
    tanggal: v.string(),
    waktu: v.string(),
    tuan_rumah: v.string(),
    alamat: v.string(),
    link_maps: v.string(),
    maqro_hujaj: v.string(),
    maqro_fathul_qorib: v.string(),
    is_aktif: v.boolean(),
    acara_berlangsung: v.optional(v.number()),
    acara_skip: v.optional(v.array(v.number())),
  }),

  personalia: defineTable({
    nama: v.string(),
    alamat: v.string(),
    lulus_mhm: v.string(),
    tahun_pulang: v.string(),
    no_wa: v.string(),
  }),

  kehadiran: defineTable({
    pertemuan_id: v.id("pertemuan"),
    personalia_id: v.id("personalia"),
    waktu_hadir: v.number(),
  })
    .index("by_pertemuan", ["pertemuan_id"])
    .index("by_pertemuan_personalia", ["pertemuan_id", "personalia_id"]),
});
