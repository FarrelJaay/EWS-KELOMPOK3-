import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { catchError, of, timeout } from 'rxjs';
import { Auth } from '../../../core/services/auth';
import { BeritaAlam, BeritaService } from '../../../core/services/berita';
import { LaporanService } from '../../../core/services/laporan';
import { HazardMapComponent } from '../hazard-map/hazard-map.component';

export interface AlertItem {
  id: number;
  level: 'Warning' | 'Info';
  hazardType: 'Erupsi' | 'Lahar' | 'Kekeringan';
  title: string;
  time: string;
  statusTag: string;
}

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
  imageLabel: string;
  photoUrl?: string;
}

export interface ChatMessage {
  sender: 'user' | 'bot';
  text: string;
}

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, HazardMapComponent],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.css',
})
export class DashboardPage implements OnInit, OnDestroy {
  private cdr = inject(ChangeDetectorRef);
  private router = inject(Router);
  private laporanService = inject(LaporanService);
  private beritaService = inject(BeritaService);
  private sanitizer = inject(DomSanitizer);
  auth = inject(Auth);

  protected readonly title = signal('LUMAJANG-RESILIENT');

  // Status kebencanaan sesuai konsep laporan PBL
  generalAlertStatus: 'NORMAL' | 'WASPADA' | 'SIAGA' | 'AWAS' = 'NORMAL';
  droughtAlertStatus: 'Normal' | 'Waspada' | 'Kritis' = 'Waspada';
  isEmergencyTriggered = false;
  isSirenMuted = false;
  isSidebarHidden = false;
  isDarkMode = false;

  private audioCtx: AudioContext | null = null;
  private sirenOscillator: OscillatorNode | null = null;
  private sirenLfo: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  // Kontrol peta & panel simulasi operator
  selectedMapLayer: 'SEMUA' | 'ERUPSI_LAHAR' | 'KEKERINGAN' | 'EVAKUASI' = 'SEMUA';
  selectedEventType = 'Erupsi';
  selectedOperatorRole = 'Operator Posko / BPBD';
  simulationMode = 'Kekeringan';

  // Laporan terpilih untuk modal deskripsi lengkap
  selectedReport: CitizenReportItem | null = null;

<<<<<<< Updated upstream
  isEditingReport = false;
  isSavingReportEdit = false;
  private deletedReportIds = new Set<string>();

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
    aiVerified: true,
=======
  // State Berita Kondisi Alam Lumajang (CRUD + Filter + Foto)
  beritaList: BeritaAlam[] = [];
  filteredBeritaList: BeritaAlam[] = [];
  selectedBeritaCategory = 'Semua';
  beritaCategories = ['Semua', 'Kekeringan', 'Angin Kencang', 'Hujan & Lahar', 'Longsor'];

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
>>>>>>> Stashed changes
  };

  isChatbotOpen = true;
  chatInput = '';
  chatMessages: ChatMessage[] = [
    {
      sender: 'bot',
      text: 'Halo! Saya AI Disaster Assistant LUMAJANG-RESILIENT. Tanyakan info jalur evakuasi, status DAS Besuk Kobokan, atau titik tangki air bersih.',
    },
  ];

  activeAlerts: AlertItem[] = [
    {
      id: 1,
      level: 'Warning',
      hazardType: 'Lahar',
      title: 'Potensi Lahar Dingin (DAS Besuk Kobokan)',
      time: 'Hari ini • Pemantauan Curah Hujan Hulu',
      statusTag: 'Pantau',
    },
    {
      id: 2,
      level: 'Info',
      hazardType: 'Kekeringan',
      title: 'Penyaluran Air Bersih Wilayah Terdampak Kekeringan',
      time: 'Update Posko • Kec. Candipuro & Pasrujambe',
      statusTag: 'Aktif',
    },
  ];

  private readonly defaultCrowdReports: CitizenReportItem[] = [
    {
      id: 101,
      title: 'Aliran Keruh & Debit Meningkat di Hulu',
      description:
        'Terpantau aliran air mulai keruh kecokelatan disertai peningkatan debit sejak hujan deras di kawasan hulu. Warga di sekitar bantaran sungai dan jalur aliran lahar diminta tetap waspada serta mengikuti arahan petugas.',
      location: 'Area DAS Besuk Kobokan, Lumajang',
      hazardType: 'Lahar',
      alertLevel: 'Siaga',
      senderName: 'Warga Lapangan',
      sentAt: 'Hari ini • 13:15 WIB',
      aiVerified: true,
      imageLabel: 'Foto Lapangan Lahar / Sungai',
    },
    {
      id: 102,
      title: 'Sumur Warga Menurun Drastis',
      description:
        'Beberapa sumur dangkal milik warga mengalami penyusutan debit air cukup signifikan sehingga kebutuhan air bersih harian mulai terganggu. Diperlukan koordinasi distribusi tangki air bersih ke titik terdampak.',
      location: 'Kec. Candipuro, Kab. Lumajang',
      hazardType: 'Kekeringan',
      alertLevel: 'Waspada',
      senderName: 'Warga Lapangan',
      sentAt: 'Hari ini • 10:40 WIB',
      aiVerified: true,
      imageLabel: 'Foto Kondisi Sumber Air',
    },
  ];

  crowdReports: CitizenReportItem[] = [...this.defaultCrowdReports];

  ngOnInit(): void {
    this.loadCrowdReports();
    this.loadBerita();
  }

  ngOnDestroy(): void {
    this.stopSiren();
    this.clearBeritaObjectUrls();
    if (this.beritaForm.fotoPreviewUrl) {
      URL.revokeObjectURL(this.beritaForm.fotoPreviewUrl);
    }
  }

  loadBerita(): void {
    this.isLoadingBerita = true;
    this.beritaError = '';

    this.beritaService
      .getAllBerita()
      .pipe(
        timeout(4500),
        catchError(() => {
          this.beritaError = 'Belum dapat memuat berita dari backend (/api/berita).';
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
      .pipe(catchError(() => of(null)))
      .subscribe((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        this.rawBeritaObjectUrls.push(url);
        this.beritaPhotoUrls[id] = this.sanitizer.bypassSecurityTrustUrl(url);
        this.cdr.detectChanges();
      });
  }

  private clearBeritaObjectUrls(): void {
    for (const url of this.rawBeritaObjectUrls) {
      URL.revokeObjectURL(url);
    }
    this.rawBeritaObjectUrls = [];
    this.beritaPhotoUrls = {};
  }

  selectBeritaCategory(category: string): void {
    this.selectedBeritaCategory = category;
    this.filterBerita();
    this.cdr.detectChanges();
  }

  private filterBerita(): void {
    if (this.selectedBeritaCategory === 'Semua') {
      this.filteredBeritaList = [...this.beritaList];
    } else {
      this.filteredBeritaList = this.beritaList.filter(
        (b) => b.kategori?.toLowerCase() === this.selectedBeritaCategory.toLowerCase(),
      );
    }
  }

  openBeritaDetail(item: BeritaAlam): void {
    this.selectedBeritaDetail = item;
    this.cdr.detectChanges();
  }

  closeBeritaDetail(): void {
    this.selectedBeritaDetail = null;
    this.cdr.detectChanges();
  }

  openCreateBerita(): void {
    this.editingBeritaId = null;
    this.beritaError = '';
    if (this.beritaForm.fotoPreviewUrl) {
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
    this.cdr.detectChanges();
  }

  openEditBerita(item: BeritaAlam, event?: Event): void {
    event?.stopPropagation();
    this.editingBeritaId = item.id;
    this.beritaError = '';
    if (this.beritaForm.fotoPreviewUrl) {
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
    this.cdr.detectChanges();
  }

  closeBeritaForm(): void {
    if (this.beritaForm.fotoPreviewUrl) {
      URL.revokeObjectURL(this.beritaForm.fotoPreviewUrl);
    }
    this.beritaForm.fotoPreviewUrl = '';
    this.beritaForm.foto = null;
    this.showBeritaFormModal = false;
    this.editingBeritaId = null;
    this.cdr.detectChanges();
  }

  onBeritaFotoChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files && input.files.length > 0 ? input.files[0] : null;
    if (this.beritaForm.fotoPreviewUrl) {
      URL.revokeObjectURL(this.beritaForm.fotoPreviewUrl);
    }
    this.beritaForm.foto = file;
    this.beritaForm.fotoPreviewUrl = file ? URL.createObjectURL(file) : '';
    this.cdr.detectChanges();
  }

  saveBerita(): void {
    if (
      !this.beritaForm.judul.trim() ||
      !this.beritaForm.wilayahNama.trim() ||
      !this.beritaForm.ringkasanDampak.trim() ||
      !this.beritaForm.deskripsi.trim()
    ) {
      this.beritaError = 'Judul, wilayah, ringkasan dampak, dan deskripsi wajib diisi.';
      this.cdr.detectChanges();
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

    const req$ =
      this.editingBeritaId !== null
        ? this.beritaService.updateBerita(this.editingBeritaId, payload)
        : this.beritaService.createBerita(payload);

    req$.subscribe({
      next: () => {
        this.isSavingBerita = false;
        this.closeBeritaForm();
        this.loadBerita();
      },
      error: () => {
        this.isSavingBerita = false;
        this.beritaError = 'Gagal menyimpan berita ke server.';
        this.cdr.detectChanges();
      },
    });
  }

  deleteBerita(item: BeritaAlam, event?: Event): void {
    event?.stopPropagation();
    const ok = window.confirm(`Hapus berita "${item.judul}"?`);
    if (!ok) return;

    this.beritaError = '';
    this.beritaService.deleteBerita(item.id).subscribe({
      next: () => {
        if (this.selectedBeritaDetail?.id === item.id) {
          this.selectedBeritaDetail = null;
        }
        this.loadBerita();
      },
      error: () => {
        this.beritaError = 'Gagal menghapus berita.';
        this.cdr.detectChanges();
      },
    });
  }

  loadCrowdReports(): void {
    const cached = this.laporanService.getCachedReports();
    this.mergeReports(cached);

    this.laporanService
      .getReports()
      .pipe(
        timeout(4500),
        catchError(() => of(cached)),
      )
      .subscribe((rows) => {
        this.mergeReports(Array.isArray(rows) ? rows : cached);
        this.cdr.detectChanges();
      });
  }

  private mergeReports(incoming: CitizenReportItem[]): void {
    const combined = [...incoming, ...this.defaultCrowdReports];
    const seen = new Set<string>();
    const unique: CitizenReportItem[] = [];

    for (const item of combined) {
      const key = String(item.id);
      if (!seen.has(key) && !this.deletedReportIds.has(key)) {
        seen.add(key);
        unique.push(item);
      }
    }

    this.crowdReports = unique;
  }

  openReportDetail(report: CitizenReportItem): void {
    this.selectedReport = report;
    this.isEditingReport = false;
    this.cdr.detectChanges();
  }

  closeReportDetail(): void {
    this.selectedReport = null;
    this.isEditingReport = false;
    this.cdr.detectChanges();
  }

  startEditReport(report: CitizenReportItem): void {
    this.editReportForm = {
      title: report.title,
      location: report.location,
      hazardType: report.hazardType,
      alertLevel: report.alertLevel ?? 'Waspada',
      description: report.description || report.title,
      aiVerified: report.aiVerified,
    };
    this.isEditingReport = true;
    this.cdr.detectChanges();
  }

  cancelEditReport(): void {
    this.isEditingReport = false;
    this.cdr.detectChanges();
  }

  saveEditedReport(): void {
    if (
      !this.selectedReport ||
      !this.editReportForm.title.trim() ||
      !this.editReportForm.location.trim()
    ) {
      return;
    }

    const targetId = this.selectedReport.id;
    const updatedItem: CitizenReportItem = {
      ...this.selectedReport,
      title: this.editReportForm.title.trim(),
      location: this.editReportForm.location.trim(),
      hazardType: this.editReportForm.hazardType,
      alertLevel: this.editReportForm.alertLevel,
      description: this.editReportForm.description.trim(),
      aiVerified: this.editReportForm.aiVerified,
    };

    this.isSavingReportEdit = true;
    this.crowdReports = this.crowdReports.map((item) =>
      String(item.id) === String(targetId) ? updatedItem : item,
    );
    this.selectedReport = updatedItem;
    this.isEditingReport = false;
    this.isSavingReportEdit = false;
    this.cdr.detectChanges();

    this.laporanService
      .updateReport(targetId, updatedItem)
      .pipe(
        timeout(4000),
        catchError(() => of(updatedItem)),
      )
      .subscribe();
  }

  deleteReport(report: CitizenReportItem): void {
    const confirmed =
      typeof window !== 'undefined'
        ? window.confirm(`Hapus laporan "${report.title}"?`)
        : true;
    if (!confirmed) return;

    const targetKey = String(report.id);
    this.deletedReportIds.add(targetKey);
    this.crowdReports = this.crowdReports.filter((item) => String(item.id) !== targetKey);
    this.closeReportDetail();

    this.laporanService
      .deleteReport(report.id)
      .pipe(
        timeout(4000),
        catchError(() => of(void 0)),
      )
      .subscribe();
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  toggleSidebar(): void {
    this.isSidebarHidden = !this.isSidebarHidden;
    this.cdr.detectChanges();

    setTimeout(() => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('resize'));
      }
    }, 280);
  }

  toggleDarkMode(): void {
    this.isDarkMode = !this.isDarkMode;
    this.cdr.detectChanges();
  }

  triggerEmergencyAlert(): void {
    this.isEmergencyTriggered = !this.isEmergencyTriggered;
    if (this.isEmergencyTriggered) {
      this.generalAlertStatus = 'AWAS';
      this.startSiren();

      const mappedHazard: 'Erupsi' | 'Lahar' | 'Kekeringan' =
        this.selectedEventType === 'Lahar'
          ? 'Lahar'
          : this.selectedEventType === 'Kekeringan'
            ? 'Kekeringan'
            : 'Erupsi';
      this.activeAlerts.unshift({
        id: Date.now(),
        level: 'Warning',
        hazardType: mappedHazard,
        title: `DARURAT (${this.selectedEventType.toUpperCase()}) - Siaran Peringatan Dipicu`,
        time: 'Baru saja • Automated Emergency Broadcast',
        statusTag: 'AWAS',
      });
    } else {
      this.generalAlertStatus = 'NORMAL';
      this.stopSiren();
    }
    this.cdr.detectChanges();
  }

  toggleSirenMute(): void {
    this.isSirenMuted = !this.isSirenMuted;
    if (this.sirenGain && this.audioCtx) {
      this.sirenGain.gain.setValueAtTime(this.isSirenMuted ? 0 : 0.22, this.audioCtx.currentTime);
    }
    this.cdr.detectChanges();
  }

  private startSiren(): void {
    if (typeof window === 'undefined') return;
    this.stopSiren();
    this.isSirenMuted = false;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.audioCtx = new AudioCtx();
    const osc = this.audioCtx.createOscillator();
    const lfo = this.audioCtx.createOscillator();
    const lfoGain = this.audioCtx.createGain();
    const masterGain = this.audioCtx.createGain();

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
  }

  private stopSiren(): void {
    try {
      this.sirenOscillator?.stop();
      this.sirenOscillator?.disconnect();
      this.sirenLfo?.stop();
      this.sirenLfo?.disconnect();
      this.sirenGain?.disconnect();
      if (this.audioCtx && this.audioCtx.state !== 'closed') {
        this.audioCtx.close();
      }
    } catch {
      // Abaikan jika node audio sudah berhenti
    } finally {
      this.sirenOscillator = null;
      this.sirenLfo = null;
      this.sirenGain = null;
      this.audioCtx = null;
    }
  }

  broadcastAlert(alert: AlertItem): void {
    alert.statusTag = 'Terkirim';
  }

  sendChatMessage(customQuestion?: string): void {
    const question = (customQuestion ?? this.chatInput).trim();
    if (!question) return;

    this.chatMessages.push({ sender: 'user', text: question });

    let reply =
      'Untuk informasi darurat resmi di Kabupaten Lumajang, pastikan selalu mengikuti arahan Posko BPBD setempat dan jalur evakuasi yang telah ditetapkan.';

    const lower = question.toLowerCase();
    if (lower.includes('evakuasi') || lower.includes('lahar') || lower.includes('semeru')) {
      reply =
        'Jika terjadi peningkatan aktivitas Semeru atau banjir lahar di DAS Besuk Kobokan, segera jauhi aliran sungai/lembah dan menuju posko evakuasi aman terdekat.';
    } else if (lower.includes('air') || lower.includes('kekeringan')) {
      reply =
        'Pantau titik distribusi tangki air bersih pada layer Kekeringan di peta utama dan cek pembaruan penyaluran air di panel Active Alerts.';
    }

    this.chatMessages.push({ sender: 'bot', text: reply });
    if (!customQuestion) {
      this.chatInput = '';
    }
  }
}
