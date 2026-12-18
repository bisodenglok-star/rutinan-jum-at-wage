import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

// --- LOGIN ADMIN ---
export const cekLoginAdmin = mutation({
  args: { username: v.string(), password: v.string() },
  handler: async (_, args) => {
    const validUser = process.env.ADMIN_USERNAME || "admin";
    const validPass = process.env.ADMIN_PASSWORD || "pphm123";
    return args.username === validUser && args.password === validPass;
  },
});

// --- QUERY PUBLIK ---
export const getDataUtama = query({
  args: {},
  handler: async (ctx) => {
    const semuaPertemuan = await ctx.db.query("pertemuan").order("desc").collect();
    const pertemuanAktif = semuaPertemuan.find((p) => p.is_aktif) || semuaPertemuan[0] || null;
    const riwayatPertemuan = semuaPertemuan.filter((p) => !pertemuanAktif || p._id !== pertemuanAktif._id);

    const personalia = await ctx.db.query("personalia").collect();
    personalia.sort((a, b) => a.nama.localeCompare(b.nama));

    let hadirAktifIds: string[] = [];
    if (pertemuanAktif) {
      const absen = await ctx.db
        .query("kehadiran")
        .withIndex("by_pertemuan", (q) => q.eq("pertemuan_id", pertemuanAktif._id))
        .collect();
      hadirAktifIds = absen.map((a) => a.personalia_id);
    }

    return {
      pertemuanAktif,
      riwayatPertemuan,
      personalia,
      hadirAktifIds,
    };
  },
});

export const getHadirByPertemuan = query({
  args: { pertemuan_id: v.id("pertemuan") },
  handler: async (ctx, args) => {
    const absen = await ctx.db
      .query("kehadiran")
      .withIndex("by_pertemuan", (q) => q.eq("pertemuan_id", args.pertemuan_id))
      .collect();

    const hasil = [];
    for (const item of absen) {
      const orang = await ctx.db.get(item.personalia_id);
      if (orang) hasil.push(orang);
    }
    hasil.sort((a, b) => a.nama.localeCompare(b.nama));
    return hasil;
  },
});

// --- MUTATION ADMIN ---
export const simpanPertemuan = mutation({
  args: {
    id: v.optional(v.id("pertemuan")),
    tanggal: v.string(),
    waktu: v.string(),
    tuan_rumah: v.string(),
    alamat: v.string(),
    link_maps: v.string(),
    maqro_hujaj: v.string(),
    maqro_fathul_qorib: v.string(),
    buatBaruAktif: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { id, buatBaruAktif, ...data } = args;
    if (id) {
      await ctx.db.patch(id, data);
      return id;
    } else {
      if (buatBaruAktif) {
        const lama = await ctx.db.query("pertemuan").collect();
        for (const p of lama) {
          if (p.is_aktif) await ctx.db.patch(p._id, { is_aktif: false });
        }
      }
      return await ctx.db.insert("pertemuan", { ...data, is_aktif: true });
    }
  },
});
export const hapusPertemuan = mutation({
  args: { id: v.id("pertemuan") },
  handler: async (ctx, args) => {
    const absen = await ctx.db
      .query("kehadiran")
      .withIndex("by_pertemuan", (q) => q.eq("pertemuan_id", args.id))
      .collect();
    for (const a of absen) {
      await ctx.db.delete(a._id);
    }
    await ctx.db.delete(args.id);
  },
});

export const setPertemuanAktif = mutation({
  args: { id: v.id("pertemuan") },
  handler: async (ctx, args) => {
    const semua = await ctx.db.query("pertemuan").collect();
    for (const p of semua) {
      await ctx.db.patch(p._id, { is_aktif: p._id === args.id });
    }
  },
});

export const toggleKehadiran = mutation({
  args: {
    pertemuan_id: v.id("pertemuan"),
    personalia_id: v.id("personalia"),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("kehadiran")
      .withIndex("by_pertemuan_personalia", (q) =>
        q.eq("pertemuan_id", args.pertemuan_id).eq("personalia_id", args.personalia_id)
      )
      .first();

    if (existing) {
      await ctx.db.delete(existing._id);
      return false;
    } else {
      await ctx.db.insert("kehadiran", {
        pertemuan_id: args.pertemuan_id,
        personalia_id: args.personalia_id,
        waktu_hadir: Date.now(),
      });
      return true;
    }
  },
});

export const simpanPersonalia = mutation({
  args: {
    id: v.optional(v.id("personalia")),
    nama: v.string(),
    alamat: v.string(),
    lulus_mhm: v.string(),
    tahun_pulang: v.string(),
    no_wa: v.string(),
  },
  handler: async (ctx, args) => {
    const { id, ...data } = args;
    if (id) {
      await ctx.db.patch(id, data);
    } else {
      await ctx.db.insert("personalia", data);
    }
  },
});

export const hapusPersonalia = mutation({
  args: { id: v.id("personalia") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});
export const importBanyakPersonalia = mutation({
  args: {
    daftar: v.array(
      v.object({
        nama: v.string(),
        alamat: v.string(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("personalia").collect();
    const namaSudahAda = new Set(existing.map((e) => e.nama.toLowerCase().trim()));

    let masuk = 0;
    for (const item of args.daftar) {
      if (!namaSudahAda.has(item.nama.toLowerCase().trim())) {
        await ctx.db.insert("personalia", {
          nama: item.nama,
          alamat: item.alamat,
          lulus_mhm: "",
          tahun_pulang: "",
          no_wa: "",
        });
        masuk++;
      }
    }
    return masuk;
  },
});
export const importBanyakPersonalia = mutation({
  args: {
    daftar: v.array(
      v.object({
        nama: v.string(),
        alamat: v.string(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("personalia").collect();
    const namaSudahAda = new Set(existing.map((e) => e.nama.toLowerCase().trim()));

    let masuk = 0;
    for (const item of args.daftar) {
      if (!namaSudahAda.has(item.nama.toLowerCase().trim())) {
        await ctx.db.insert("personalia", {
          nama: item.nama,
          alamat: item.alamat,
          lulus_mhm: "",
          tahun_pulang: "",
          no_wa: "",
        });
        masuk++;
      }
    }
    return masuk;
  },
});
