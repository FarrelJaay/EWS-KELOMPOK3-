import { Component, AfterViewInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import * as L from 'leaflet';

@Component({
  selector: 'app-hazard-map',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './hazard-map.component.html',
  styleUrls: ['./hazard-map.component.css']
})
export class HazardMapComponent implements AfterViewInit, OnDestroy {
  private map!: L.Map;

  // Layer Groups untuk kontrol toggle di UI
  private eruptionLayer = L.layerGroup();
  private droughtLayer = L.layerGroup();
  private facilitiesLayer = L.layerGroup();
  private evacuationRouteLayer = L.layerGroup();

  // State checkbox filter layer
  layersVisibility = {
    eruption: true,
    drought: true,
    facilities: true,
    evacuationRoute: true
  };

  ngAfterViewInit(): void {
    this.initMap();
    this.loadDummySpatialData();
  }

  private initMap(): void {
    // Pusat peta di wilayah Gunung Semeru - Candipuro - Pasrujambe, Lumajang
    this.map = L.map('lumajang-map', {
      center: [-8.1350, 113.0050],
      zoom: 12,
      zoomControl: true
    });

    // Basemap OpenStreetMap
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap contributors | LUMAJANG-RESILIENT'
    }).addTo(this.map);

    // Pasang semua layer default ke peta
    this.eruptionLayer.addTo(this.map);
    this.droughtLayer.addTo(this.map);
    this.facilitiesLayer.addTo(this.map);
    this.evacuationRouteLayer.addTo(this.map);
  }

  private createCustomIcon(color: string, label: string): L.DivIcon {
    return L.divIcon({
      className: 'custom-map-pin',
      html: `<div style="
        background-color: ${color};
        color: white;
        font-weight: bold;
        font-size: 11px;
        width: 28px;
        height: 28px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid white;
        box-shadow: 0 2px 6px rgba(0,0,0,0.35);
      ">${label}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    });
  }

  private loadDummySpatialData(): void {
    // 1. ZONA MERAH: KRB Gunung Semeru & DAS Besuk Kobokan
    const semeruKrbPolygon = L.polygon([
      [-8.1077, 112.9224], // Puncak Semeru
      [-8.1450, 112.9150],
      [-8.1920, 112.9680], // DAS Besuk Kobokan
      [-8.1750, 113.0050],
      [-8.1200, 112.9650]
    ], {
      color: '#dc2626',
      fillColor: '#ef4444',
      fillOpacity: 0.35,
      weight: 2
    }).bindPopup(`
      <b>Zona Rawan Erupsi & Lahar Dingin</b><br>
      Area: KRB Gunung Semeru & DAS Besuk Kobokan<br>
      Status: <b>Waspada Aliran Lahar</b>
    `);
    this.eruptionLayer.addLayer(semeruKrbPolygon);

    // 2. ZONA ORANYE: Rawan Kekeringan (Pasrujambe & Candipuro)
    const droughtPolygon = L.polygon([
      [-8.0650, 113.0050],
      [-8.1150, 113.0100],
      [-8.1550, 113.0550],
      [-8.1200, 113.0950],
      [-8.0680, 113.0650]
    ], {
      color: '#d97706',
      fillColor: '#f59e0b',
      fillOpacity: 0.30,
      weight: 2,
      dashArray: '5, 5'
    }).bindPopup(`
      <b>Zona Krisis Air Bersih / Kekeringan</b><br>
      Wilayah: Kec. Pasrujambe & Kec. Candipuro<br>
      Status: <b>Waspada Kekeringan</b>
    `);
    this.droughtLayer.addLayer(droughtPolygon);

    // 3. MARKER FASILITAS: Posko Evakuasi & Tangki Air Bersih
    const poskoCandipuro = L.marker([-8.1489, 113.0631], {
      icon: this.createCustomIcon('#16a34a', 'P')
    }).bindPopup(`
      <b>Posko Evakuasi Utama Candipuro</b><br>
      Kapasitas: 450 Pengungsi | Dapur Umum Aktif
    `);

    const tangkiAirPasrujambe = L.marker([-8.0812, 113.0254], {
      icon: this.createCustomIcon('#2563eb', 'AIR')
    }).bindPopup(`
      <b>Tangki Air Bersih Pasrujambe</b><br>
      Kapasitas: 5.000 Liter (Terisi 80%)
    `);

    this.facilitiesLayer.addLayer(poskoCandipuro);
    this.facilitiesLayer.addLayer(tangkiAirPasrujambe);

    // 4. JALUR EVAKUASI (Polyline dari titik rawan ke Posko Candipuro)
    const evacuationRoute = L.polyline([
      [-8.1725, 112.9642], // Titik pantau Besuk Kobokan
      [-8.1650, 113.0120],
      [-8.1489, 113.0631]  // Posko Candipuro
    ], {
      color: '#15803d',
      weight: 4,
      dashArray: '8, 6'
    }).bindPopup('<b>Jalur Evakuasi Resmi</b><br>Arah: Besuk Kobokan → Posko Candipuro');
    this.evacuationRouteLayer.addLayer(evacuationRoute);
  }

  // Fungsi toggle layer dari panel kontrol peta
  toggleLayer(layerName: 'eruption' | 'drought' | 'facilities' | 'evacuationRoute'): void {
    const layerMap = {
      eruption: this.eruptionLayer,
      drought: this.droughtLayer,
      facilities: this.facilitiesLayer,
      evacuationRoute: this.evacuationRouteLayer
    };

    const targetLayer = layerMap[layerName];
    if (this.layersVisibility[layerName]) {
      targetLayer.addTo(this.map);
    } else {
      this.map.removeLayer(targetLayer);
    }
  }

  // Method publik agar komponen lain (misal klik laporan warga) bisa mengarahkan peta ke koordinat tertentu
  public focusOnCoordinate(lat: number, lng: number, zoom = 15): void {
    if (this.map) {
      this.map.flyTo([lat, lng], zoom, { duration: 1.2 });
    }
  }

  ngOnDestroy(): void {
    if (this.map) {
      this.map.remove();
    }
  }
}