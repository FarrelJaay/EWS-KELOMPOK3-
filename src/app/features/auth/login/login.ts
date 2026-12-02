import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Auth } from '../../../core/services/auth';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.html',
})
export class Login {
  private auth = inject(Auth);
  private router = inject(Router);

  email = '';
  kataSandi = '';
  loading = false;
  errorMsg = '';

  onSubmit(): void {
    this.errorMsg = '';
    this.loading = true;

    this.auth.login(this.email, this.kataSandi).subscribe({
      next: () => {
        this.loading = false;
        this.router.navigate(['/']);
      },
      error: () => {
        this.loading = false;
        this.errorMsg = 'Email atau kata sandi tidak valid.';
      },
    });
  }
}
