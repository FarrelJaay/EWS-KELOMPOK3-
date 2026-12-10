import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, switchMap, throwError } from 'rxjs';

export type TingkatPeringatan = 'WASPADA' | 'SIAGA' | 'AWAS';
export type JenisBencanaDashboard = 'Erupsi' | 'Lahar' | 'Kekeringan';

export interface JenisBencanaOption {
  id: number;
  nama: string;
  deskripsi?: string;
  aktif?: boolean;
}

export interface PeringatanResponse {
  id: number;
  namaJenisBencana: string;
  namaWilayah: string | null;
  namaPetugas: string;
  judul: string;
  pesan: string;
  tingkatPeringatan: TingkatPeringatan | string;
  statusAktif: boolean;
  waktuMulai: string;
  waktuBerakhir: string | null;
}

export interface PeringatanRequest {
  idJenisBencana: number;
  idWilayah: number | null;
  judul: string;
  pesan: string;
  tingkatPeringatan: TingkatPeringatan;
  waktuBerakhir: string | null;
}

@Injectable({ providedIn: 'root' })
export class PeringatanService {
  private readonly apiUrl = 'http://localhost:8080/api';
  private readonly peringatanUrl = `${this.apiUrl}/peringatan`;
  private readonly jenisBencanaUrl = `${this.apiUrl}/jenis-bencana`;

  constructor(private http: HttpClient) {}

  /** Mengambil peringatan yang masih aktif. Endpoint GET ini publik di backend. */
  getPeringatanAktif(): Observable<PeringatanResponse[]> {
    return this.http.get<PeringatanResponse[]>(this.peringatanUrl);
  }

  /** Membuat peringatan. ID jenis bencana dicari dari API, bukan ditebak dari ID tetap. */
  buatPeringatanDarurat(
    jenisPilihan: JenisBencanaDashboard,
    tingkat: TingkatPeringatan = 'AWAS',
  ): Observable<PeringatanResponse> {
    return this.http.get<JenisBencanaOption[]>(this.jenisBencanaUrl).pipe(
      map((daftar) => {
        const target = this.normalisasiNamaJenis(jenisPilihan);
        const jenis = daftar.find((item) =>
          this.normalisasiNamaJenis(item.nama).includes(target),
        );

        if (!jenis) {
          throw new Error(
            `Jenis bencana ${jenisPilihan} tidak ditemukan pada /api/jenis-bencana.`,
          );
        }

        const request: PeringatanRequest = {
          idJenisBencana: jenis.id,
          idWilayah: null,
          judul: `PERINGATAN DARURAT ${jenisPilihan.toUpperCase()}`,
          pesan: this.buatPesan(jenisPilihan),
          tingkatPeringatan: tingkat,
          waktuBerakhir: null,
        };

        return request;
      }),
      switchMap((request) =>
        this.http.post<PeringatanResponse>(this.peringatanUrl, request),
      ),
    );
  }

  /** Menonaktifkan satu peringatan aktif yang dipilih Admin. */
  nonaktifkanPeringatan(id: number): Observable<PeringatanResponse> {
    return this.http.patch<PeringatanResponse>(
      `${this.peringatanUrl}/${id}/nonaktifkan`,
      {},
    );
  }

  private normalisasiNamaJenis(value: string): string {
    const text = String(value ?? '').trim().toUpperCase();
    if (text.includes('ERUPSI') || text.includes('VULKANIK') || text.includes('SEMERU')) {
      return 'ERUPSI';
    }
    if (text.includes('LAHAR') || text.includes('BANJIR')) {
      return 'LAHAR';
    }
    if (text.includes('KERING') || text.includes('AIR')) {
      return 'KEKERINGAN';
    }
    return text.replace(/[^A-Z0-9]/g, '');
  }

  private buatPesan(jenis: JenisBencanaDashboard): string {
    switch (jenis) {
      case 'Erupsi':
        return 'Peringatan darurat aktivitas erupsi. Warga diminta mengikuti informasi resmi dan arahan evakuasi dari petugas berwenang.';
      case 'Lahar':
        return 'Peringatan darurat potensi aliran lahar. Jauhi aliran sungai dan jalur lahar, serta ikuti arahan evakuasi dari petugas berwenang.';
      case 'Kekeringan':
        return 'Pemberitahuan kondisi darurat kekeringan. Warga diminta mengikuti informasi distribusi air bersih dari petugas berwenang.';
    }
  }
}
