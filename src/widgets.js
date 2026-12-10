// -----------------------------------------------------------------------------
// Dashboard widget: the state of the Snoo bassinets at a glance, with the
// shortcuts a parent needs at 3 a.m. (start, stop, white noise).
//
// The device-bound tiles are LIVE (they follow the published states); the
// status row and the buttons are computed here, from the last known state.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { FEATURE, deviceExternalId, featureExternalId } from './devices/bassinet.js';
import { LEVEL_OPTION_TO_NUMBER } from './snoo/model.js';

const logger = createLogger({ name: 'widgets' });

export const SNOO_STATUS_WIDGET = 'snoo_status';

export const ACTIONS = {
  START: 'start',
  STOP: 'stop',
  WHITE_NOISE_ON: 'white_noise_on',
  WHITE_NOISE_OFF: 'white_noise_off',
};

const LEVEL_LABELS = [
  { en: 'Stopped', fr: 'Arrêté', de: 'Gestoppt', es: 'Detenido' },
  { en: 'Baseline', fr: 'Base', de: 'Basis', es: 'Base' },
  { en: 'Level 1', fr: 'Niveau 1', de: 'Stufe 1', es: 'Nivel 1' },
  { en: 'Level 2', fr: 'Niveau 2', de: 'Stufe 2', es: 'Nivel 2' },
  { en: 'Level 3', fr: 'Niveau 3', de: 'Stufe 3', es: 'Nivel 3' },
  { en: 'Level 4', fr: 'Niveau 4', de: 'Stufe 4', es: 'Nivel 4' },
];

const OFFLINE = {
  en: 'No Snoo connected',
  fr: 'Aucun Snoo connecté',
  de: 'Kein Snoo verbunden',
  es: 'Ningún Snoo conectado',
};

const toast = (en, fr, de, es) => ({ en, fr, de, es });

function bassinetComponents(gladys, service, snoo) {
  const serial = snoo.serialNumber;
  const state = service.states.get(serial);
  const live = (feature, label, icon) => ({
    type: 'value',
    label,
    icon,
    device_feature: featureExternalId(gladys, serial, feature),
  });
  const device = deviceExternalId(gladys, serial);
  return [
    {
      type: 'status',
      items: [
        {
          label: snoo.name,
          icon: 'moon',
          value: state ? LEVEL_LABELS[state.level] : OFFLINE,
          color: !state
            ? WIDGET_COLORS.NEUTRAL
            : state.running
              ? WIDGET_COLORS.SUCCESS
              : WIDGET_COLORS.INFO,
        },
      ],
    },
    live(
      FEATURE.STATE,
      { en: 'Sleep state', fr: 'État de sommeil', de: 'Schlafstatus', es: 'Estado de sueño' },
      'moon',
    ),
    live(
      FEATURE.WHITE_NOISE,
      { en: 'White noise', fr: 'Bruit blanc', de: 'Weißes Rauschen', es: 'Ruido blanco' },
      'volume-2',
    ),
    {
      type: 'button',
      label: state?.running
        ? { en: 'Stop', fr: 'Arrêter', de: 'Stoppen', es: 'Detener' }
        : { en: 'Start', fr: 'Démarrer', de: 'Starten', es: 'Iniciar' },
      icon: state?.running ? 'square' : 'play',
      style: 'primary',
      action: {
        key: state?.running ? ACTIONS.STOP : ACTIONS.START,
        params: { device },
      },
    },
    {
      type: 'button',
      label: state?.whiteNoise
        ? {
            en: 'White noise off',
            fr: 'Couper le bruit blanc',
            de: 'Rauschen aus',
            es: 'Apagar ruido blanco',
          }
        : { en: 'White noise on', fr: 'Bruit blanc', de: 'Rauschen an', es: 'Ruido blanco' },
      icon: 'volume-2',
      style: 'secondary',
      action: {
        key: state?.whiteNoise ? ACTIONS.WHITE_NOISE_OFF : ACTIONS.WHITE_NOISE_ON,
        params: { device },
      },
    },
  ];
}

export const WIDGETS = {
  [SNOO_STATUS_WIDGET]: {
    async get(gladys, { service }) {
      logger.debug(`onWidgetGet <- ${SNOO_STATUS_WIDGET}`);
      const snoos = [...service.snoos.values()];
      if (snoos.length === 0) {
        return {
          ttl_seconds: 60,
          components: [
            {
              type: 'status',
              items: [
                { label: OFFLINE, icon: 'moon', value: OFFLINE, color: WIDGET_COLORS.NEUTRAL },
              ],
            },
          ],
        };
      }
      return {
        // The status row follows the states: index.js nudges the widget on
        // each change, the TTL is a safety net.
        ttl_seconds: 120,
        components: snoos.flatMap((snoo) => bassinetComponents(gladys, service, snoo)),
      };
    },

    async action(gladys, { actionKey, params, service }) {
      logger.info(`onWidgetAction <- ${SNOO_STATUS_WIDGET}.${actionKey}`);
      switch (actionKey) {
        case ACTIONS.START:
          await service.setLevel(params.device, LEVEL_OPTION_TO_NUMBER.baseline);
          return toast('Snoo started', 'Snoo démarré', 'Snoo gestartet', 'Snoo iniciado');
        case ACTIONS.STOP:
          await service.setLevel(params.device, LEVEL_OPTION_TO_NUMBER.stop);
          return toast('Snoo stopped', 'Snoo arrêté', 'Snoo gestoppt', 'Snoo detenido');
        case ACTIONS.WHITE_NOISE_ON:
          await service.setWhiteNoise(params.device, true);
          return toast(
            'White noise on',
            'Bruit blanc activé',
            'Rauschen an',
            'Ruido blanco activado',
          );
        case ACTIONS.WHITE_NOISE_OFF:
          await service.setWhiteNoise(params.device, false);
          return toast(
            'White noise off',
            'Bruit blanc coupé',
            'Rauschen aus',
            'Ruido blanco apagado',
          );
        default:
          // Throwing acks the action as failed: the message reaches the user.
          throw new Error(`Unknown widget action: ${actionKey}`);
      }
    },
  },
};

/** Ask the core to re-pull every widget now instead of waiting for the TTL. */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
