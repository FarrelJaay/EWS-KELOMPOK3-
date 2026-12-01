import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catchError, of, timeout } from 'rxjs';
import { HazardMapComponent } from './features/dashboard/hazard-map/hazard-map.component';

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
  selector: 'app-root',
  imports: [CommonModule, FormsModule, HazardMapComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private http = inject(HttpClient, { optional: true });
  private cdr = inject(ChangeDetectorRef);
  private readonly REPORT_API_URL = 'http://localhost:8080/api/reports';
  protected readonly title = signal('LUMAJANG-RESILIENT');

  // Status kebencanaan sesuai konsep laporan PBL
  generalAlertStatus: 'NORMAL' | 'WASPADA' | 'SIAGA' | 'AWAS' = 'NORMAL';
  droughtAlertStatus: 'Normal' | 'Waspada' | 'Kritis' = 'Waspada';
  isEmergencyTriggered = false;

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

  triggerEmergencyAlert(): void {
    this.isEmergencyTriggered = !this.isEmergencyTriggered;
    if (this.isEmergencyTriggered) {
      this.generalAlertStatus = 'AWAS';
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

    // 1. Langsung tampilkan di Citizen Crowd-Source Reports detik ini juga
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

    // 2. Langsung reset form & tutup preview foto tanpa klik Hapus
    this.newReportLocation = '';
    this.newReportNotes = '';
    this.selectedReportFile = null;
    this.reportImagePreview = null;
    this.reportUploadError = '';
    this.isSubmittingReport = false;
    this.cdr.detectChanges();

    // 3. Kirim ke Back-End Spring Boot di latar belakang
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
          catchError(() => of(null))
        )
        .subscribe((res) => {
          if (res?.photoUrl) {
            const serverPhoto =
              res.photoUrl.startsWith('data:') || res.photoUrl.startsWith('http')
                ? res.photoUrl
                : `http://localhost:8080${res.photoUrl}`;

            this.crowdReports = this.crowdReports.map((item) =>
              item.id === tempId ? { ...item, id: res.id || tempId, photoUrl: serverPhoto } : item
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