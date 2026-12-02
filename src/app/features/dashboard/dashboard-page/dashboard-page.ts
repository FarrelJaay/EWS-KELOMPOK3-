import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, of, timeout } from 'rxjs';
import { Auth } from '../../../core/services/auth';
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
  id: number;
  title: string;
  location: string;
  hazardType: 'Erupsi' | 'Lahar' | 'Kekeringan';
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
export class DashboardPage implements OnDestroy {
  private http = inject(HttpClient, { optional: true });
  private cdr = inject(ChangeDetectorRef);
  private router = inject(Router);
  auth = inject(Auth);

  private readonly REPORT_API_URL = 'http://localhost:8080/api/reports';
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

  // Form laporan warga cepat
  newReportLocation = '';
  newReportHazard: 'Erupsi' | 'Lahar' | 'Kekeringan' = 'Lahar';
  newReportNotes = '';
  selectedReportFile: File | null = null;
  reportImagePreview: string | null = null;
  reportUploadError = '';
  isSubmittingReport = false;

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

  crowdReports: CitizenReportItem[] = [
    {
      id: 101,
      title: 'Aliran Keruh & Debit Meningkat di Hulu',
      location: 'Area DAS Besuk Kobokan, Lumajang',
      hazardType: 'Lahar',
      aiVerified: true,
      imageLabel: 'Foto Lapangan Lahar / Sungai',
    },
    {
      id: 102,
      title: 'Sumur Warga Menurun Drastis',
      location: 'Kec. Candipuro, Kab. Lumajang',
      hazardType: 'Kekeringan',
      aiVerified: true,
      imageLabel: 'Foto Kondisi Sumber Air',
    },
  ];

  ngOnDestroy(): void {
    this.stopSiren();
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  toggleSidebar(): void {
    this.isSidebarHidden = !this.isSidebarHidden;
    this.cdr.detectChanges();

    // Paksa peta Leaflet menyesuaikan ukuran layar setelah sidebar bergeser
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

  onReportFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.reportUploadError = '';

    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    if (!file.type.startsWith('image/')) {
      this.reportUploadError = 'File harus berupa gambar (JPG/PNG/WEBP).';
      this.clearReportFile();
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      this.reportUploadError = 'Ukuran maksimal gambar 10MB.';
      this.clearReportFile();
      return;
    }

    this.selectedReportFile = file;
    this.reportImagePreview = URL.createObjectURL(file);
    input.value = '';
    this.cdr.detectChanges();
  }

  clearReportFile(): void {
    if (this.reportImagePreview) {
      URL.revokeObjectURL(this.reportImagePreview);
    }
    this.selectedReportFile = null;
    this.reportImagePreview = null;
    this.cdr.detectChanges();
  }

  submitCrowdReport(): void {
    if (!this.newReportLocation.trim()) {
      this.reportUploadError = 'Isi lokasi kejadian terlebih dahulu.';
      return;
    }

    const locationText = this.newReportLocation.trim();
    const hazardValue = this.newReportHazard;
    const noteText = this.newReportNotes.trim() || `Laporan Kejadian ${hazardValue}`;
    const photoPreviewUrl = this.reportImagePreview ?? undefined;
    const fileToSend = this.selectedReportFile;
    const fileLabel = fileToSend ? fileToSend.name : `Lampiran ${hazardValue}`;
    const tempId = Date.now();

    this.crowdReports = [
      {
        id: tempId,
        title: noteText,
        location: locationText,
        hazardType: hazardValue,
        aiVerified: true,
        imageLabel: fileLabel,
        photoUrl: photoPreviewUrl,
      },
      ...this.crowdReports,
    ];

    this.newReportLocation = '';
    this.newReportNotes = '';
    this.selectedReportFile = null;
    this.reportImagePreview = null;
    this.reportUploadError = '';
    this.isSubmittingReport = false;
    this.cdr.detectChanges();

    if (this.http) {
      const formData = new FormData();
      formData.append('location', locationText);
      formData.append('hazardType', hazardValue);
      formData.append('description', noteText);
      if (fileToSend) {
        formData.append('photo', fileToSend, fileToSend.name);
      }

      this.http
        .post<any>(this.REPORT_API_URL, formData)
        .pipe(
          timeout(3000),
          catchError(() => of(null)),
        )
        .subscribe((res) => {
          if (res?.photoUrl) {
            const serverPhoto =
              res.photoUrl.startsWith('data:') || res.photoUrl.startsWith('http')
                ? res.photoUrl
                : `http://localhost:8080${res.photoUrl}`;

            this.crowdReports = this.crowdReports.map((item) =>
              item.id === tempId ? { ...item, id: res.id || tempId, photoUrl: serverPhoto } : item,
            );
            this.cdr.detectChanges();
          }
        });
    }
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
