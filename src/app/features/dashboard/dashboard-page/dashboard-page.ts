import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';

import {
  EMPTY,
  Subscription,
  catchError,
  forkJoin,
  of,
  switchMap,
  timeout,
  timer,
} from 'rxjs';

import { Auth } from '../../../core/services/auth';
import { BeritaAlam, BeritaService } from '../../../core/services/berita';
import { LaporanService } from '../../../core/services/laporan';

import {
  JenisBencanaDashboard,
  PeringatanResponse,
  PeringatanService,
} from '../../../core/services/peringatan';

import { HazardMapComponent } from '../hazard-map/hazard-map.component';

// =====================================================
// INTERFACE PERINGATAN
// =====================================================

export interface AlertItem {
  id: number;
  level: 'Warning' | 'Info';
  hazardType: 'Erupsi' | 'Lahar' | 'Kekeringan';
  title: string;
  time: string;
  statusTag: string;
  tingkatPeringatan: string;
  message: string;
}

// =====================================================
// INTERFACE LAPORAN WARGA
// =====================================================

export interface CitizenReportItem {
  id: number | string;
  title: string;
  description: string;
  location: string;
  hazardType: 'Erupsi' | 'Lahar' | 'Kekeringan';
  alertLevel?: 'Waspada' | 'Siaga' | 'Awas';
  senderName?: string;
  sentAt?: string;
  aiVerified: boolean;
  statusVerifikasi?: 'MENUNGGU' | 'DIVERIFIKASI' | 'DITOLAK' | string;
  catatanPetugas?: string | null;
  imageLabel: string;
  photoUrl?: string;
}

// =====================================================
// INTERFACE CHATBOT
// =====================================================

export interface ChatMessage {
  sender: 'user' | 'bot';
  text: string;
}

type TingkatStatus = 'NORMAL' | 'WASPADA' | 'SIAGA' | 'AWAS';

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    HazardMapComponent,
  ],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.css',
})
export class DashboardPage implements OnInit, OnDestroy {

  // =====================================================
  // INJECTION
  // =====================================================

  private readonly cdr = inject(ChangeDetectorRef);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly laporanService = inject(LaporanService);
  private readonly beritaService = inject(BeritaService);
  private readonly peringatanService = inject(PeringatanService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly auth = inject(Auth);

  protected readonly title = signal('LUMAJANG-RESILIENT');

  private get isBrowser(): boolean {
    return isPlatformBrowser(this.platformId);
  }

  // =====================================================
  // SUBSCRIPTION
  // =====================================================

  private alertPollingSubscription?: Subscription;
  private currentEmergencyAlertId: number | null = null;

  // =====================================================
  // STATUS DASHBOARD
  // =====================================================

  generalAlertStatus: 'NORMAL' | 'WASPADA' | 'SIAGA' | 'AWAS' = 'NORMAL';

  droughtAlertStatus: 'Normal' | 'Waspada' | 'Kritis' = 'Waspada';

  isEmergencyTriggered = false;
  isSirenMuted = false;
  sirenNotificationsEnabled = false;
  isCreatingAlert = false;

  alertError = '';

  isSidebarHidden = false;
  isDarkMode = false;

  // =====================================================
  // WEB AUDIO SIRENE
  // =====================================================

  private audioCtx: AudioContext | null = null;
  private sirenOscillator: OscillatorNode | null = null;
  private sirenLfo: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  // =====================================================
  // KONTROL PETA DAN SIMULASI ADMIN
  // =====================================================

  selectedMapLayer:
    | 'SEMUA'
    | 'ERUPSI_LAHAR'
    | 'KEKERINGAN'
    | 'EVAKUASI' = 'SEMUA';

  selectedEventType: JenisBencanaDashboard = 'Erupsi';

  selectedOperatorRole = 'Operator Posko / BPBD';

  simulationMode = 'Kekeringan';

  // =====================================================
  // DATA LAPORAN
  // =====================================================

  selectedReport: CitizenReportItem | null = null;

  isEditingReport = false;
  isSavingReportEdit = false;

  private deletedReportIds = new Set<string>();

  crowdReports: CitizenReportItem[] = [];

  editReportForm: {
    title: string;
    location: string;
    hazardType: 'Erupsi' | 'Lahar' | 'Kekeringan';
    alertLevel: 'Waspada' | 'Siaga' | 'Awas';
    description: string;
    aiVerified: boolean;
  } = {
    title: '',
    location: '',
    hazardType: 'Lahar',
    alertLevel: 'Waspada',
    description: '',
    aiVerified: false,
  };

  // =====================================================
  // DATA BERITA
  // =====================================================

  beritaList: BeritaAlam[] = [];

  filteredBeritaList: BeritaAlam[] = [];

  selectedBeritaCategory = 'Semua';

  beritaCategories = [
    'Semua',
    'Kekeringan',
    'Angin Kencang',
    'Hujan & Lahar',
    'Longsor',
  ];

  beritaPhotoUrls: Record<number, SafeUrl> = {};

  private rawBeritaObjectUrls: string[] = [];

  isLoadingBerita = false;
  isSavingBerita = false;

  beritaError = '';

  selectedBeritaDetail: BeritaAlam | null = null;

  showBeritaFormModal = false;

  editingBeritaId: number | null = null;

  beritaForm = {
    judul: '',
    kategori: 'Kekeringan',
    wilayahNama: '',
    ringkasanDampak: '',
    deskripsi: '',
    sumber: 'BPBD / Tim Pantau Lumajang',
    foto: null as File | null,
    fotoPreviewUrl: '',
  };

  // =====================================================
  // DATA PERINGATAN
  // =====================================================

  activeAlerts: AlertItem[] = [];

  // =====================================================
  // CHATBOT
  // =====================================================

  isChatbotOpen = true;

  chatInput = '';

  chatMessages: ChatMessage[] = [
    {
      sender: 'bot',
      text:
        'Halo! Saya AI Disaster Assistant LUMAJANG-RESILIENT. ' +
        'Tanyakan info jalur evakuasi, status DAS Besuk Kobokan, ' +
        'atau titik tangki air bersih.',
    },
  ];

  // =====================================================
  // LIFECYCLE
  // =====================================================

  ngOnInit(): void {
    this.loadCrowdReports();
    this.loadBerita();
    this.startAlertPolling();
  }

  ngOnDestroy(): void {
    this.alertPollingSubscription?.unsubscribe();

    this.stopSiren(true);

    this.clearBeritaObjectUrls();

    if (this.isBrowser && this.beritaForm.fotoPreviewUrl) {
      URL.revokeObjectURL(this.beritaForm.fotoPreviewUrl);
    }
  }

  // =====================================================
  // PEMERIKSAAN ROLE
  // =====================================================

  isAdmin(): boolean {
    return this.auth.hasRole('ADMIN');
  }

  isWarga(): boolean {
    return this.auth.hasRole('WARGA');
  }

  // =====================================================
  // BERITA ALAM
  // =====================================================

  loadBerita(): void {
    if (!this.isBrowser) return;

    this.isLoadingBerita = true;
    this.beritaError = '';

    this.beritaService
      .getAllBerita()
      .pipe(
        timeout(4500),

        catchError((error) => {
          console.error('Gagal memuat berita:', error);

          this.beritaError =
            'Belum dapat memuat berita dari backend (/api/berita).';

          return of([] as BeritaAlam[]);
        }),
      )
      .subscribe((rows) => {
        this.clearBeritaObjectUrls();

        this.beritaList = Array.isArray(rows) ? rows : [];

        this.filterBerita();

        this.isLoadingBerita = false;

        for (const item of this.beritaList) {
          if (item.fotoPath) {
            this.loadBeritaPhoto(item.id);
          }
        }

        this.cdr.detectChanges();
      });
  }

  private loadBeritaPhoto(id: number): void {
    this.beritaService
      .getFotoBlob(id)
      .pipe(
        catchError(() => of(null)),
      )
      .subscribe((blob) => {
        if (!blob || !this.isBrowser) return;

        const url = URL.createObjectURL(blob);

        this.rawBeritaObjectUrls.push(url);

        this.beritaPhotoUrls[id] =
          this.sanitizer.bypassSecurityTrustUrl(url);

        this.cdr.detectChanges();
      });
  }

  private clearBeritaObjectUrls(): void {
    if (this.isBrowser) {
      for (const url of this.rawBeritaObjectUrls) {
        URL.revokeObjectURL(url);
      }
    }

    this.rawBeritaObjectUrls = [];
    this.beritaPhotoUrls = {};
  }

  selectBeritaCategory(category: string): void {
    this.selectedBeritaCategory = category;
    this.filterBerita();
  }

  private filterBerita(): void {
    if (this.selectedBeritaCategory === 'Semua') {
      this.filteredBeritaList = [...this.beritaList];
      return;
    }

    this.filteredBeritaList = this.beritaList.filter(
      (item) =>
        item.kategori?.toLowerCase() ===
        this.selectedBeritaCategory.toLowerCase(),
    );
  }

  openBeritaDetail(item: BeritaAlam): void {
    this.selectedBeritaDetail = item;
  }

  closeBeritaDetail(): void {
    this.selectedBeritaDetail = null;
  }

  openCreateBerita(): void {
    if (!this.isAdmin()) return;

    this.editingBeritaId = null;
    this.beritaError = '';

    if (this.isBrowser && this.beritaForm.fotoPreviewUrl) {
      URL.revokeObjectURL(this.beritaForm.fotoPreviewUrl);
    }

    this.beritaForm = {
      judul: '',
      kategori: 'Kekeringan',
      wilayahNama: '',
      ringkasanDampak: '',
      deskripsi: '',
      sumber: 'BPBD / Tim Pantau Lumajang',
      foto: null,
      fotoPreviewUrl: '',
    };

    this.showBeritaFormModal = true;
  }

  openEditBerita(item: BeritaAlam, event?: Event): void {
    if (!this.isAdmin()) return;

    event?.stopPropagation();

    this.editingBeritaId = item.id;
    this.beritaError = '';

    if (this.isBrowser && this.beritaForm.fotoPreviewUrl) {
      URL.revokeObjectURL(this.beritaForm.fotoPreviewUrl);
    }

    this.beritaForm = {
      judul: item.judul,
      kategori: item.kategori,
      wilayahNama: item.wilayahNama,
      ringkasanDampak: item.ringkasanDampak,
      deskripsi: item.deskripsi,
      sumber: item.sumber || 'BPBD / Tim Pantau Lumajang',
      foto: null,
      fotoPreviewUrl: '',
    };

    this.showBeritaFormModal = true;
  }

  closeBeritaForm(): void {
    if (this.isBrowser && this.beritaForm.fotoPreviewUrl) {
      URL.revokeObjectURL(this.beritaForm.fotoPreviewUrl);
    }

    this.beritaForm.fotoPreviewUrl = '';
    this.beritaForm.foto = null;
    this.showBeritaFormModal = false;
    this.editingBeritaId = null;
  }

  onBeritaFotoChange(event: Event): void {
    if (!this.isAdmin()) return;

    const input = event.target as HTMLInputElement;

    const file = input.files?.[0] ?? null;

    if (this.isBrowser && this.beritaForm.fotoPreviewUrl) {
      URL.revokeObjectURL(this.beritaForm.fotoPreviewUrl);
    }

    this.beritaForm.foto = file;

    this.beritaForm.fotoPreviewUrl =
      file && this.isBrowser
        ? URL.createObjectURL(file)
        : '';
  }

  saveBerita(): void {
    if (!this.isAdmin()) return;

    if (
      !this.beritaForm.judul.trim() ||
      !this.beritaForm.wilayahNama.trim() ||
      !this.beritaForm.ringkasanDampak.trim() ||
      !this.beritaForm.deskripsi.trim()
    ) {
      this.beritaError =
        'Judul, wilayah, ringkasan dampak, dan deskripsi wajib diisi.';

      return;
    }

    this.isSavingBerita = true;
    this.beritaError = '';

    const payload = {
      judul: this.beritaForm.judul,
      kategori: this.beritaForm.kategori,
      wilayahNama: this.beritaForm.wilayahNama,
      ringkasanDampak: this.beritaForm.ringkasanDampak,
      deskripsi: this.beritaForm.deskripsi,
      sumber: this.beritaForm.sumber,
      foto: this.beritaForm.foto,
    };

    const request$ =
      this.editingBeritaId !== null
        ? this.beritaService.updateBerita(
            this.editingBeritaId,
            payload,
          )
        : this.beritaService.createBerita(payload);

    request$.subscribe({
      next: () => {
        this.isSavingBerita = false;
        this.closeBeritaForm();
        this.loadBerita();
      },

      error: (error) => {
        console.error('Gagal menyimpan berita:', error);

        this.isSavingBerita = false;
        this.beritaError = 'Gagal menyimpan berita ke server.';

        this.cdr.detectChanges();
      },
    });
  }

  deleteBerita(item: BeritaAlam, event?: Event): void {
    if (!this.isAdmin()) return;

    event?.stopPropagation();

    if (
      !this.isBrowser ||
      !window.confirm(`Hapus berita "${item.judul}"?`)
    ) {
      return;
    }

    this.beritaError = '';

    this.beritaService.deleteBerita(item.id).subscribe({
      next: () => {
        if (this.selectedBeritaDetail?.id === item.id) {
          this.selectedBeritaDetail = null;
        }

        this.loadBerita();
      },

      error: (error) => {
        console.error('Gagal menghapus berita:', error);

        this.beritaError = 'Gagal menghapus berita.';

        this.cdr.detectChanges();
      },
    });
  }

  // =====================================================
  // LAPORAN WARGA DAN LAPORAN PUBLIK
  // =====================================================

  loadCrowdReports(): void {
    if (!this.isBrowser) return;

    const cached = this.laporanService.getCachedReports();

    // Tampilkan cache lebih dahulu.
    this.mergeReports(cached);

    // ==========================================
    // ADMIN
    // ADMIN dapat melihat seluruh laporan.
    // ==========================================

    if (this.isAdmin()) {
      this.laporanService
        .getReports()
        .pipe(
          timeout(6000),

          catchError((error) => {
            console.error(
              'Gagal mengambil seluruh laporan:',
              error,
            );

            return of(cached);
          }),
        )
        .subscribe((rows) => {
          this.mergeReports(
            Array.isArray(rows) ? rows : [],
          );

          this.cdr.detectChanges();
        });

      return;
    }

    // ==========================================
    // WARGA
    // WARGA melihat laporan sendiri dan laporan publik.
    // ==========================================

    if (this.isWarga()) {
      forkJoin({
        laporanSaya: this.laporanService
          .getReports()
          .pipe(
            timeout(6000),

            catchError((error) => {
              console.error(
                'Gagal mengambil laporan milik warga:',
                error,
              );

              return of(cached);
            }),
          ),

        laporanPublik: this.laporanService
          .getPublicReports()
          .pipe(
            timeout(6000),

            catchError((error) => {
              console.error(
                'Gagal mengambil laporan publik:',
                error,
              );

              return of([] as CitizenReportItem[]);
            }),
          ),
      }).subscribe(({ laporanSaya, laporanPublik }) => {
        const semuaLaporan = [
          ...laporanSaya,
          ...laporanPublik,
        ];

        this.mergeReports(semuaLaporan);

        this.cdr.detectChanges();
      });

      return;
    }

    // ==========================================
    // PENGUNJUNG TANPA LOGIN
    // Hanya melihat laporan yang terverifikasi.
    // ==========================================

    this.laporanService
      .getPublicReports()
      .pipe(
        timeout(6000),

        catchError((error) => {
          console.error(
            'Gagal mengambil laporan publik:',
            error,
          );

          return of([] as CitizenReportItem[]);
        }),
      )
      .subscribe((rows) => {
        this.mergeReports(rows);
        this.cdr.detectChanges();
      });
  }

  // =====================================================
  // MENGGABUNGKAN LAPORAN DAN MENCEGAH DUPLIKAT
  // =====================================================

  private mergeReports(incoming: CitizenReportItem[]): void {
    const seen = new Set<string>();

    this.crowdReports = incoming.filter((item) => {
      const key = String(item.id);

      if (
        seen.has(key) ||
        this.deletedReportIds.has(key)
      ) {
        return false;
      }

      seen.add(key);

      return true;
    });
  }

  // =====================================================
  // DETAIL LAPORAN
  // =====================================================

  openReportDetail(report: CitizenReportItem): void {
    this.selectedReport = report;
    this.isEditingReport = false;
  }

  closeReportDetail(): void {
    this.selectedReport = null;
    this.isEditingReport = false;
  }

  // =====================================================
  // VERIFIKASI LAPORAN OLEH ADMIN
  // =====================================================

  verifikasiLaporan(
    report: CitizenReportItem,
    status: 'DIVERIFIKASI' | 'DITOLAK',
  ): void {
    if (!this.isAdmin() || typeof report.id !== 'number') {
      return;
    }

    const label =
      status === 'DIVERIFIKASI'
        ? 'menyetujui'
        : 'menolak';

    if (
      this.isBrowser &&
      !window.confirm(
        `Yakin ingin ${label} laporan "${report.title}"?`,
      )
    ) {
      return;
    }

    this.laporanService
      .verifyReport(report.id, status)
      .subscribe({
        next: () => {
          this.closeReportDetail();
          this.loadCrowdReports();
        },

        error: (error) => {
          console.error(
            'Gagal memverifikasi laporan:',
            error,
          );

          this.alertError =
            error?.error?.detail ||
            error?.error?.message ||
            'Gagal memverifikasi laporan. Periksa role ADMIN dan endpoint backend.';

          this.cdr.detectChanges();
        },
      });
  }

  // =====================================================
  // EDIT LAPORAN
  // =====================================================

  startEditReport(report: CitizenReportItem): void {
    // Endpoint PUT laporan belum tersedia.
    if (!this.isAdmin()) return;

    this.editReportForm = {
      title: report.title,
      location: report.location,
      hazardType: report.hazardType,
      alertLevel: report.alertLevel ?? 'Waspada',
      description: report.description || report.title,
      aiVerified: report.aiVerified,
    };

    this.isEditingReport = true;
  }

  cancelEditReport(): void {
    this.isEditingReport = false;
  }

  saveEditedReport(): void {
    if (!this.isAdmin()) return;

    this.alertError =
      'Fitur edit laporan belum tersedia di endpoint backend.';

    this.isEditingReport = false;
  }

  // =====================================================
  // HAPUS LAPORAN
  // =====================================================

  deleteReport(report: CitizenReportItem): void {
    // Endpoint DELETE laporan belum tersedia.
    if (!this.isAdmin()) return;

    this.alertError =
      'Fitur hapus laporan belum tersedia di endpoint backend.';
  }

  // =====================================================
  // POLLING PERINGATAN AKTIF
  // =====================================================

  private startAlertPolling(): void {
    if (!this.isBrowser) return;

    this.alertPollingSubscription?.unsubscribe();

    this.alertPollingSubscription = timer(0, 5000)
      .pipe(
        switchMap(() =>
          this.peringatanService
            .getPeringatanAktif()
            .pipe(
              timeout(4500),

              catchError((error) => {
                console.error(
                  'Gagal memperbarui peringatan:',
                  error,
                );

                return EMPTY;
              }),
            ),
        ),
      )
      .subscribe((rows) => {
        this.applyActiveAlerts(rows);
      });
  }

  // =====================================================
  // MEMPERBARUI PERINGATAN AKTIF
  // =====================================================

  private applyActiveAlerts(
    rows: PeringatanResponse[],
  ): void {
    const mapped = (
      Array.isArray(rows) ? rows : []
    )
      .filter((item) => item.statusAktif === true)
      .map((item) =>
        this.mapPeringatanToAlert(item),
      );

    this.activeAlerts = mapped;

    const highest = mapped.reduce<TingkatStatus>(
      (current, item) => {
        const rank = this.statusRank(
          item.tingkatPeringatan,
        );

        return rank > this.statusRank(current)
          ? item.tingkatPeringatan as TingkatStatus
          : current;
      },
      'NORMAL',
    );

    this.generalAlertStatus = highest;

    this.isEmergencyTriggered = mapped.some(
      (item) => item.level === 'Warning',
    );

    const drought = mapped.find(
      (item) => item.hazardType === 'Kekeringan',
    );

    this.droughtAlertStatus = drought
      ? (
          drought.tingkatPeringatan === 'AWAS'
            ? 'Kritis'
            : 'Waspada'
        )
      : 'Normal';

    if (
      this.currentEmergencyAlertId !== null &&
      !mapped.some(
        (item) =>
          item.id === this.currentEmergencyAlertId,
      )
    ) {
      this.currentEmergencyAlertId = null;
    }

    const adaPeringatanSerius = mapped.some(
      (item) => item.level === 'Warning',
    );

    if (!adaPeringatanSerius) {
      this.stopSiren();
      this.isSirenMuted = false;
    } else if (
      this.isWarga() &&
      this.sirenNotificationsEnabled &&
      !this.sirenOscillator
    ) {
      this.startSiren();
    }

    this.cdr.detectChanges();
  }

  // =====================================================
  // PEMETAAN PERINGATAN
  // =====================================================

  private mapPeringatanToAlert(
    item: PeringatanResponse,
  ): AlertItem {
    const rawJenis = String(
      item.namaJenisBencana ?? '',
    ).toUpperCase();

    const hazardType: AlertItem['hazardType'] =
      rawJenis.includes('ERUPSI')
        ? 'Erupsi'
        : rawJenis.includes('KERING')
          ? 'Kekeringan'
          : 'Lahar';

    const tingkat = String(
      item.tingkatPeringatan ?? 'WASPADA',
    ).toUpperCase();

    const waktu = item.waktuMulai
      ? new Date(item.waktuMulai).toLocaleString('id-ID')
      : 'Waktu tidak tersedia';

    return {
      id: item.id,
      level:
        tingkat === 'WASPADA'
          ? 'Info'
          : 'Warning',
      hazardType,
      title: item.judul,
      time:
        `${waktu}` +
        (
          item.namaWilayah
            ? ` • ${item.namaWilayah}`
            : ''
        ),
      statusTag: 'Aktif',
      tingkatPeringatan: tingkat,
      message: item.pesan,
    };
  }

  private statusRank(status: string): number {
    switch (String(status).toUpperCase()) {
      case 'WASPADA':
        return 1;

      case 'SIAGA':
        return 2;

      case 'AWAS':
        return 3;

      default:
        return 0;
    }
  }

  // =====================================================
  // MEMBUAT PERINGATAN DARURAT
  // =====================================================

  triggerEmergencyAlert(): void {
    if (!this.isAdmin() || this.isCreatingAlert) {
      return;
    }

    this.isCreatingAlert = true;
    this.alertError = '';

    this.peringatanService
      .buatPeringatanDarurat(
        this.selectedEventType,
        'AWAS',
      )
      .subscribe({
        next: (created) => {
          this.currentEmergencyAlertId = created.id;
          this.isCreatingAlert = false;
          this.refreshActiveAlerts();
        },

        error: (error) => {
          console.error(
            'Gagal membuat peringatan:',
            error,
          );

          this.isCreatingAlert = false;

          this.alertError =
            error?.error?.detail ||
            error?.error?.message ||
            error?.message ||
            'Gagal mengaktifkan peringatan. Periksa koneksi backend dan hak akses ADMIN.';

          this.cdr.detectChanges();
        },
      });
  }

  // =====================================================
  // MENONAKTIFKAN PERINGATAN
  // =====================================================

  nonaktifkanPeringatan(alert: AlertItem): void {
    if (!this.isAdmin()) return;

    this.alertError = '';

    this.peringatanService
      .nonaktifkanPeringatan(alert.id)
      .subscribe({
        next: () => {
          if (
            this.currentEmergencyAlertId === alert.id
          ) {
            this.currentEmergencyAlertId = null;
          }

          this.refreshActiveAlerts();
        },

        error: (error) => {
          console.error(
            'Gagal menonaktifkan peringatan:',
            error,
          );

          this.alertError =
            error?.error?.detail ||
            error?.error?.message ||
            'Gagal menonaktifkan peringatan.';

          this.cdr.detectChanges();
        },
      });
  }

  nonaktifkanPeringatanTerbaru(): void {
    if (!this.isAdmin()) return;

    const target =
      this.activeAlerts.find(
        (item) => item.level === 'Warning',
      ) ?? this.activeAlerts[0];

    if (!target) {
      this.alertError =
        'Tidak ada peringatan aktif yang dapat dinonaktifkan.';

      return;
    }

    this.nonaktifkanPeringatan(target);
  }

  // =====================================================
  // MEMUAT ULANG PERINGATAN
  // =====================================================

  private refreshActiveAlerts(): void {
    this.peringatanService
      .getPeringatanAktif()
      .pipe(timeout(4500))
      .subscribe({
        next: (rows) => {
          this.applyActiveAlerts(rows);
        },

        error: (error) => {
          console.error(
            'Gagal memuat ulang peringatan:',
            error,
          );

          this.alertError =
            'Peringatan tersimpan, tetapi daftar aktif belum dapat diperbarui.';

          this.cdr.detectChanges();
        },
      });
  }

  // =====================================================
  // AKTIVASI SUARA PERINGATAN WARGA
  // =====================================================

  enableSirenNotifications(): void {
    if (!this.isBrowser || !this.isWarga()) {
      return;
    }

    this.sirenNotificationsEnabled = true;

    const AudioContextConstructor =
      window.AudioContext ||
      (
        window as Window & {
          webkitAudioContext?: typeof AudioContext;
        }
      ).webkitAudioContext;

    if (AudioContextConstructor && !this.audioCtx) {
      this.audioCtx = new AudioContextConstructor();
    }

    if (this.audioCtx?.state === 'suspended') {
      void this.audioCtx
        .resume()
        .catch((error) =>
          console.warn(
            'Audio belum dapat diaktifkan:',
            error,
          ),
        );
    }

    if (
      this.activeAlerts.some(
        (item) => item.level === 'Warning',
      )
    ) {
      this.startSiren();
    }

    this.cdr.detectChanges();
  }

  // =====================================================
  // BISUKAN / NYALAKAN SIRENE
  // =====================================================

  toggleSirenMute(): void {
    if (!this.isWarga()) return;

    this.isSirenMuted = !this.isSirenMuted;

    if (this.sirenGain && this.audioCtx) {
      this.sirenGain.gain.setValueAtTime(
        this.isSirenMuted ? 0 : 0.22,
        this.audioCtx.currentTime,
      );
    } else if (
      !this.isSirenMuted &&
      this.activeAlerts.some(
        (item) => item.level === 'Warning',
      )
    ) {
      this.startSiren();
    }

    this.cdr.detectChanges();
  }

  // =====================================================
  // MEMULAI SIRENE
  // =====================================================

  private startSiren(): void {
    if (
      !this.isBrowser ||
      !this.isWarga() ||
      this.isSirenMuted
    ) {
      return;
    }

    if (this.sirenOscillator) return;

    const AudioContextConstructor =
      window.AudioContext ||
      (
        window as Window & {
          webkitAudioContext?: typeof AudioContext;
        }
      ).webkitAudioContext;

    if (!AudioContextConstructor) return;

    try {
      this.audioCtx ??=
        new AudioContextConstructor();

      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx
          .resume()
          .catch((error) =>
            console.warn(
              'AudioContext gagal resume:',
              error,
            ),
          );
      }

      const osc =
        this.audioCtx.createOscillator();

      const lfo =
        this.audioCtx.createOscillator();

      const lfoGain =
        this.audioCtx.createGain();

      const masterGain =
        this.audioCtx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.value = 660;

      lfo.type = 'sine';
      lfo.frequency.value = 0.45;

      lfoGain.gain.value = 240;
      masterGain.gain.value = 0.22;

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      osc.connect(masterGain);
      masterGain.connect(this.audioCtx.destination);

      osc.start();
      lfo.start();

      this.sirenOscillator = osc;
      this.sirenLfo = lfo;
      this.sirenGain = masterGain;

    } catch (error) {
      console.error(
        'Tidak dapat memulai sirine:',
        error,
      );
    }
  }

  // =====================================================
  // MENGHENTIKAN SIRENE
  // =====================================================

  private stopSiren(closeContext = false): void {
    try {
      this.sirenOscillator?.stop();
      this.sirenOscillator?.disconnect();

      this.sirenLfo?.stop();
      this.sirenLfo?.disconnect();

      this.sirenGain?.disconnect();

    } catch {
      // Node audio mungkin sudah berhenti.
    } finally {
      this.sirenOscillator = null;
      this.sirenLfo = null;
      this.sirenGain = null;

      if (
        closeContext &&
        this.audioCtx &&
        this.audioCtx.state !== 'closed'
      ) {
        void this.audioCtx
          .close()
          .catch(() => undefined);

        this.audioCtx = null;
      }
    }
  }

  // =====================================================
  // LOGOUT
  // =====================================================

  logout(): void {
    this.auth.logout();

    this.stopSiren(true);

    this.router.navigate(['/login']);
  }

  // =====================================================
  // TOGGLE SIDEBAR
  // =====================================================

  toggleSidebar(): void {
    this.isSidebarHidden = !this.isSidebarHidden;

    this.cdr.detectChanges();

    if (this.isBrowser) {
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 280);
    }
  }

  // =====================================================
  // TOGGLE DARK MODE
  // =====================================================

  toggleDarkMode(): void {
    this.isDarkMode = !this.isDarkMode;
  }

  // =====================================================
  // CHATBOT
  // =====================================================

  sendChatMessage(customQuestion?: string): void {
    const question = (
      customQuestion ?? this.chatInput
    ).trim();

    if (!question) return;

    this.chatMessages.push({
      sender: 'user',
      text: question,
    });

    let reply =
      'Untuk informasi darurat resmi di Kabupaten Lumajang, ' +
      'pastikan selalu mengikuti arahan Posko BPBD setempat ' +
      'dan jalur evakuasi yang telah ditetapkan.';

    const lower = question.toLowerCase();

    if (
      lower.includes('evakuasi') ||
      lower.includes('lahar') ||
      lower.includes('semeru')
    ) {
      reply =
        'Jika terjadi peningkatan aktivitas Semeru atau banjir lahar ' +
        'di DAS Besuk Kobokan, segera jauhi aliran sungai/lembah ' +
        'dan menuju posko evakuasi aman terdekat.';

    } else if (
      lower.includes('air') ||
      lower.includes('kekeringan')
    ) {
      reply =
        'Pantau titik distribusi tangki air bersih pada layer Kekeringan ' +
        'di peta utama dan cek pembaruan penyaluran air di panel Active Alerts.';
    }

    this.chatMessages.push({
      sender: 'bot',
      text: reply,
    });

    if (!customQuestion) {
      this.chatInput = '';
    }
  }
}
