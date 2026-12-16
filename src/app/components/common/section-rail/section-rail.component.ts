/*
 *  Copyright (C) Minerva Systems, Inc - All Rights Reserved
 *  * Unauthorized copying of this file, via any medium is strictly prohibited
 *  * Proprietary and confidential.
 *
 */

import {Component, EventEmitter, Input, OnInit, Output} from '@angular/core';

/** One link of a section rail */
export interface SectionLink<T extends string = string> {
  section: T;
  name: string;
  /** A Bootstrap Icons class, e.g. bi-person */
  icon: string;
  /** What the section holds, as the link's tooltip */
  title: string;
  /** A number shown after the name, e.g. how many rows the section lists; none for null or undefined */
  count?: number | null;
}

/**
 * A workspace's left rail of sections, collapsible to icons. The screen keeps which section shows and switches it
 * on `select`; the rail only draws the links. `storageKey` remembers the collapsed choice in localStorage.
 */
@Component({
  selector: 'app-section-rail',
  templateUrl: './section-rail.component.html',
  styleUrls: ['./section-rail.component.css'],
  standalone: false
})
export class SectionRailComponent implements OnInit {
  @Input({required: true}) sections: SectionLink[] = [];
  @Input({required: true}) active = '';
  /** The rail's accessible name, e.g. "Account sections" */
  @Input() label = 'Sections';
  /** Where the collapsed choice is saved; none keeps it for this page only */
  @Input() storageKey = '';
  @Output() select = new EventEmitter<string>();

  collapsed = false;

  ngOnInit(): void {
    if (this.storageKey) {
      try {
        this.collapsed = localStorage.getItem(this.storageKey) === 'true';
      } catch {
        // private mode
      }
    }
  }

  show(section: string): void {
    if (section !== this.active) {
      this.select.emit(section);
    }
  }

  toggle(): void {
    this.collapsed = !this.collapsed;
    if (this.storageKey) {
      try {
        localStorage.setItem(this.storageKey, String(this.collapsed));
      } catch {
        // private mode: the choice lasts for this page only
      }
    }
  }
}
