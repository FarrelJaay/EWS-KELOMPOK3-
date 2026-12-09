import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Auth } from '../../../core/services/auth';
import { LaporanService } from '../../../core/services/laporan';

@Component({
  selector: 'app-report-create-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './report-create-page.html',
  styleUrl: './report-create-page.css',
})
export class ReportCreatePage implements OnDestroy {
  private laporanService = inject(LaporanService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  auth = inject(Auth);

  step: 'form' | 'confirm' = 'form';

  title = '';
  hazardType = 'Lahar';
  alertLevel: 'Waspada' | 'Siaga' | 'Awas' | 'Darurat' = 'Waspada';
  location = '';
  description = '';
  senderName = '';

  selectedPhotoFile: File | null = null;
  photoPreviewUrl: string | null = null;

  formError = '';
  isSubmitting = false;

  readonly hazardOptions = [
    'Lahar',
    'Erupsi',
    'Kekeringan',
    'Banjir',
    'Tanah Longsor',
    'Angin Kencang',
  ];

  readonly alertLevelOptions: ('Waspada' | 'Siaga' | 'Awas' | 'Darurat')[] = [
    'Waspada',
    'Siaga',
    'Awas',
    'Darurat',
  ];

  readonly lumajangLocations = [
    'Area DAS Besuk Kobokan, Kec. Candipuro',
    'Kec. Pronojiwo, Kab. Lumajang',
    'Kec. Pasrujambe, Kab. Lumajang',
    'Kec. Tempursari, Kab. Lumajang',
    'Kec. Senduro, Kab. Lumajang',
    'Kec. Lumajang Kota, Kab. Lumajang',
  ];

  ngOnDestroy(): void {
    this.revokePreviewUrl();
  }

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.formError = '';

    if (!input.files || input.files.length === 0) return;
    const file = input.files[0];

    if (!file.type.startsWith('image/')) {
      this.formError = 'Lampiran harus berupa file gambar (JPG, PNG, WEBP).';
      input.value = '';
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      this.formError = 'Ukuran maksimal foto adalah 10 MB.';
      input.value = '';
      return;
    }

    this.revokePreviewUrl();
    this.selectedPhotoFile = file;
    this.photoPreviewUrl = URL.createObjectURL(file);
    input.value = '';
    this.cdr.detectChanges();
  }

  removePhoto(): void {
    this.revokePreviewUrl();
    this.selectedPhotoFile = null;
    this.cdr.detectChanges();
  }

  proceedToConfirmation(): void {
    this.formError = '';

    if (!this.title.trim()) {
      this.formError = 'Judul atau ringkasan singkat kejadian wajib diisi.';
      return;
    }
    if (!this.location.trim()) {
      this.formError = 'Lokasi kejadian wajib dipilih atau diisi.';
      return;
    }
    if (!this.description.trim()) {
      this.formError = 'Deskripsi kondisi lapangan wajib diisi.';
      return;
    }

    this.step = 'confirm';
    this.cdr.detectChanges();
  }

  backToEdit(): void {
    this.formError = '';
    this.step = 'form';
    this.cdr.detectChanges();
  }

  confirmAndSubmit(): void {
    if (this.isSubmitting) return;
    this.isSubmitting = true;
    this.formError = '';

    this.laporanService
      .createReport({
        title: this.title,
        description: this.description,
        location: this.location,
        hazardType: this.hazardType,
        alertLevel: this.alertLevel,
        senderName: this.senderName,
        photoFile: this.selectedPhotoFile,
        photoPreviewUrl: this.photoPreviewUrl,
      })
      .pipe(
        finalize(() => {
          this.isSubmitting = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: () => {
          this.router.navigate(['/']);
        },
        error: () => {
          this.formError = 'Gagal mengirim laporan. Silakan coba lagi.';
        },
      });
  }

  private revokePreviewUrl(): void {
    if (this.photoPreviewUrl && this.photoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(this.photoPreviewUrl);
    }
    this.photoPreviewUrl = null;
  }
}
