import { TestBed } from '@angular/core/testing';

import { Laporan } from './laporan';

describe('Laporan', () => {
  let service: Laporan;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(Laporan);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
