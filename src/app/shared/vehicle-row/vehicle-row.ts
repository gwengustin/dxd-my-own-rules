import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Vehicle } from '../../core/models/client.model';
import { Dropdown } from '../dropdown/dropdown';
import { Icon } from '../icon/icon';
import { TopLayer } from '../top-layer/top-layer';
import { VehicleLogo } from '../vehicle-logo/vehicle-logo';

/**
 * A vehicle of a client (styles: global .vehicle-row): a row with a checkbox (checked = its
 * worksheets and invoices are shown), its menu (new worksheet, archive / restore), and the round
 * button of its registration document. The same on the clients page and the design system page.
 */
@Component({
  selector: 'app-vehicle-row',
  imports: [TranslatePipe, Icon, VehicleLogo, Dropdown, TopLayer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'vehicle-row',
    '[class.vehicle-row--hidden]': '!checked()',
    '[class.vehicle-row--archived]': 'vehicle().archived',
  },
  template: `
    <div class="list-row vehicle-row__card" [class.is-hover]="hover()">
      <label class="vehicle-row__toggle">
        <input
          class="visually-hidden"
          type="checkbox"
          [checked]="checked()"
          (change)="toggle.emit()"
        />
        <span class="vehicle-row__check" aria-hidden="true">
          @if (checked()) {
            <app-icon name="check" />
          }
        </span>
        <app-vehicle-logo [vehicle]="vehicle().name" [kind]="vehicle().kind" />
        <span class="list-row__main">
          <span class="text-strong">{{
            vehicle().name || ('clients.unnamedVehicle' | translate)
          }}</span>
          @if (vehicle().plate) {
            <span class="text-secondary">{{ vehicle().plate }}</span>
          }
        </span>
        @if (vehicle().archived) {
          <span class="status-chip">{{ 'clients.vehicleArchived' | translate }}</span>
        }
      </label>
      <!-- Actions of the vehicle: a new worksheet for it, archive / restore it -->
      <div class="vehicle-row__more" appDropdown #menu="appDropdown">
        <button
          type="button"
          class="icon-button icon-button--inline"
          aria-haspopup="menu"
          [attr.aria-expanded]="menu.open()"
          [attr.aria-label]="'clients.vehicleActions' | translate"
          [attr.title]="'clients.vehicleActions' | translate"
          (click)="menu.toggle()"
        >
          <app-icon name="more" />
        </button>
        @if (menu.open()) {
          <div appTopLayer class="dropdown-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              class="dropdown-menu__item"
              [disabled]="!vehicle().name.trim() || vehicle().archived"
              (click)="menu.close(); createWorksheet.emit()"
            >
              <app-icon name="tool" />
              {{ 'clients.createWorksheet' | translate }}
            </button>
            <button
              type="button"
              role="menuitem"
              class="dropdown-menu__item"
              (click)="menu.close(); setArchived.emit(!vehicle().archived)"
            >
              <app-icon [name]="vehicle().archived ? 'unarchive' : 'archive'" />
              {{
                (vehicle().archived ? 'clients.restoreVehicle' : 'clients.archiveVehicle')
                  | translate
              }}
            </button>
          </div>
        }
      </div>
    </div>
    <button
      type="button"
      class="icon-button icon-button--secondary"
      aria-haspopup="dialog"
      [attr.aria-label]="'registration.open' | translate"
      [attr.title]="'registration.open' | translate"
      (click)="openRegistration.emit()"
    >
      <app-icon name="registration" />
    </button>
  `,
})
export class VehicleRow {
  readonly vehicle = input.required<Pick<Vehicle, 'name' | 'plate' | 'kind' | 'archived'>>();
  /** Its worksheets and invoices are shown */
  readonly checked = input(true);
  /** The hover look without the pointer (design system page) */
  readonly hover = input(false);

  readonly toggle = output<void>();
  readonly createWorksheet = output<void>();
  readonly setArchived = output<boolean>();
  readonly openRegistration = output<void>();
}
