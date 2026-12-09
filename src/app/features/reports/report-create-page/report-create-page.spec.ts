import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ReportCreatePage } from './report-create-page';

describe('ReportCreatePage', () => {
  let component: ReportCreatePage;
  let fixture: ComponentFixture<ReportCreatePage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReportCreatePage],
    }).compileComponents();

    fixture = TestBed.createComponent(ReportCreatePage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
