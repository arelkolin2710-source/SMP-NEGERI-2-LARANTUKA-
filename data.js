// Kueri data bersama untuk admin & guru.
import { db, collection, getDocs, query, where, getCountFromServer } from "./firebase.js";
import { S, cached, bust, normKelas } from "./util.js";

const urut = (a, b) => String(a.nama).localeCompare(String(b.nama), "id");

export async function semuaSiswa(force = false) {
  if (force) bust("siswa");
  return cached("siswa", 120000, async () => {
    const s = await getDocs(query(collection(db, "users"), where("role", "==", "siswa")));
    return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(urut);
  });
}
export async function semuaGuru(force = false) {
  if (force) bust("guru");
  return cached("guru", 120000, async () => {
    const s = await getDocs(query(collection(db, "users"), where("role", "in", ["guru", "admin"])));
    return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort(urut);
  });
}
export async function siswaByKelas(daftar) {
  const out = [];
  const arr = [...new Set(daftar)];
  for (let i = 0; i < arr.length; i += 10) {
    const s = await getDocs(query(collection(db, "users"), where("kelas", "in", arr.slice(i, i + 10))));
    s.docs.forEach((d) => { const x = { id: d.id, ...d.data() }; if (x.role === "siswa") out.push(x); });
  }
  return out.sort(urut);
}
export async function daftarKelas(force = false) {
  if (force) bust("kelas");
  return cached("kelas", 120000, async () => {
    const s = await getDocs(collection(db, "kelas"));
    const set = new Set(s.docs.map((d) => d.data().nama || d.id));
    (S.cache.siswa ? S.cache.siswa.v : []).forEach((x) => x.kelas && set.add(normKelas(x.kelas)));
    return [...set].sort((a, b) => a.localeCompare(b, "id", { numeric: true }));
  });
}
export async function hitung(coll, ...cond) {
  const q = cond.length ? query(collection(db, coll), ...cond.map((c) => where(...c))) : collection(db, coll);
  return (await getCountFromServer(q)).data().count;
}
