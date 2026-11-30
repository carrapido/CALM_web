import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../services/api-client'
import {
  APPOINTMENTS_AWAITING_ORDERS,
  button,
  CARLOS_CHIP,
  chipsIn,
  chooseAppointment,
  chooseChip,
  currentStep,
  dayHeading,
  daySlots,
  findDay,
  LUCIA_CHIP,
  MARIA_CHIP,
  orderDetail,
  renderAgendaCalendar,
  renderDayView,
  slotAt,
} from './calendar-test-kit'
import { activeServices, field, inactiveServices, renderCatalog, serviceCard } from './catalog-test-kit'
import { CLIENTS, clientCard, clientList, renderClients } from './clients-test-kit'
import { InMemoryAgendaRepository } from './in-memory-agenda-repository'
import { InMemoryCatalogRepository } from './in-memory-catalog-repository'
import { InMemoryClientsRepository } from './in-memory-clients-repository'
import { InMemoryOrdersRepository } from './in-memory-orders-repository'

const CONNECTION_FAILED = 'No pudimos conectar con el servidor. Revisa que la API esté encendida.'
// What fetch throws when the server does not answer at all.
const NETWORK_FAILURE = new TypeError('Failed to fetch')
const SERVICE_IN_USE = new ApiError(
  409,
  'service_in_use',
  'No se puede eliminar porque hay citas que usan este servicio. Desactívalo para ocultarlo a los clientes.',
)
const SERVICE_GONE = new ApiError(404, 'not_found', 'El servicio no existe.')
const APPOINTMENT_HAS_ORDER = new ApiError(
  409,
  'appointment_has_order',
  'Esta cita ya tiene un pedido; cancela o entrega el pedido primero.',
)
const NO_ACTIVE_ORDER = new ApiError(404, 'not_found', 'No hay un pedido activo con ese folio.')
const WEDNESDAY = 'Miércoles 28 de octubre'
const SATURDAY = 'Sábado 24 de octubre'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('A catálogo action that fails', () => {
  it('says why a service an appointment uses was not deleted, and deletes it on a retry that works', async () => {
    vi.spyOn(InMemoryCatalogRepository.prototype, 'deleteService').mockRejectedValueOnce(SERVICE_IN_USE)
    renderCatalog()

    const embroidery = await serviceCard(inactiveServices(), 'Bordado')
    await userEvent.click(within(embroidery).getByRole('button', { name: 'Eliminar' }))
    await userEvent.click(within(embroidery).getByRole('button', { name: 'Sí, eliminar' }))

    expect(await within(embroidery).findByRole('alert')).toHaveTextContent(SERVICE_IN_USE.message)
    expect(await inactiveServices()).toHaveTextContent('Bordado')

    await userEvent.click(within(embroidery).getByRole('button', { name: 'Sí, eliminar' }))

    await waitFor(() => expect(screen.queryByText('Bordado')).not.toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps a service active and says so when deactivating it fails', async () => {
    vi.spyOn(InMemoryCatalogRepository.prototype, 'updateService').mockRejectedValueOnce(NETWORK_FAILURE)
    renderCatalog()

    const waist = await serviceCard(activeServices(), 'Ajuste de cintura')
    await userEvent.click(within(waist).getByRole('button', { name: 'Desactivar' }))
    await userEvent.click(within(waist).getByRole('button', { name: 'Sí, desactivar' }))

    expect(await within(waist).findByRole('alert')).toHaveTextContent(CONNECTION_FAILED)
    expect(await activeServices()).toHaveTextContent('Ajuste de cintura')
  })

  it('keeps a service deactivated and says so when activating it again fails', async () => {
    vi.spyOn(InMemoryCatalogRepository.prototype, 'updateService').mockRejectedValueOnce(SERVICE_GONE)
    renderCatalog()

    const embroidery = await serviceCard(inactiveServices(), 'Bordado')
    await userEvent.click(within(embroidery).getByRole('button', { name: 'Activar de nuevo' }))

    expect(await within(embroidery).findByRole('alert')).toHaveTextContent('El servicio no existe.')
    expect(await inactiveServices()).toHaveTextContent('Bordado')
  })

  it('keeps the service form and what she typed when saving fails, until she changes it', async () => {
    vi.spyOn(InMemoryCatalogRepository.prototype, 'addService').mockRejectedValueOnce(NETWORK_FAILURE)
    renderCatalog()
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar servicio' }))

    await userEvent.type(field('Nombre del servicio'), 'Botones')
    await userEvent.type(field('Precio base (MXN)'), '30')
    await userEvent.click(button('Guardar servicio'))

    expect(await screen.findByRole('alert')).toHaveTextContent(CONNECTION_FAILED)
    expect(screen.getByRole('heading', { name: 'Nuevo servicio' })).toBeInTheDocument()
    expect(field('Nombre del servicio')).toHaveValue('Botones')

    await userEvent.type(field('Nombre del servicio'), 's')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('A client action that fails', () => {
  it('says the server is unreachable and keeps her when deleting her fails', async () => {
    vi.spyOn(InMemoryClientsRepository.prototype, 'remove').mockRejectedValueOnce(NETWORK_FAILURE)
    renderClients(new InMemoryClientsRepository(CLIENTS, { 1: { appointments: 2, orders: 1 } }))

    const rosa = await clientCard('Rosa Méndez')
    await userEvent.click(within(rosa).getByRole('button', { name: 'Borrar cliente' }))
    await userEvent.click(await within(rosa).findByRole('button', { name: 'Borrar cliente' }))

    expect(await within(rosa).findByRole('alert')).toHaveTextContent(CONNECTION_FAILED)
    expect(screen.getByRole('status')).toHaveTextContent('')
    expect(within(await clientList()).getAllByRole('listitem')).toHaveLength(3)
  })
})

describe('An agenda action that fails', () => {
  it('keeps the appointment and says why when cancelling it fails', async () => {
    vi.spyOn(InMemoryAgendaRepository.prototype, 'cancelAppointment').mockRejectedValueOnce(APPOINTMENT_HAS_ORDER)
    await renderDayView()

    const detail = await chooseAppointment('María López')
    await userEvent.click(within(detail).getByRole('button', { name: 'Cancelar cita' }))
    await userEvent.click(within(detail).getByRole('button', { name: 'Sí, cancelar la cita' }))

    expect(await within(detail).findByRole('alert')).toHaveTextContent(APPOINTMENT_HAS_ORDER.message)
    expect(await slotAt('10:30')).toHaveTextContent('María López')
  })

  it('keeps the appointment and says why when cancelling it from its month chip fails', async () => {
    vi.spyOn(InMemoryAgendaRepository.prototype, 'cancelAppointment').mockRejectedValueOnce(NETWORK_FAILURE)
    renderAgendaCalendar()
    await chooseChip(SATURDAY, MARIA_CHIP)

    const detail = screen.getByRole('region', { name: 'Detalle de la cita' })
    await userEvent.click(within(detail).getByRole('button', { name: 'Cancelar cita' }))
    await userEvent.click(within(detail).getByRole('button', { name: 'Sí, cancelar la cita' }))

    expect(await within(detail).findByRole('alert')).toHaveTextContent(CONNECTION_FAILED)
    expect(chipsIn(await findDay(SATURDAY))).toEqual([MARIA_CHIP])
  })

  it('keeps the day open and says why when blocking it fails', async () => {
    vi.spyOn(InMemoryAgendaRepository.prototype, 'blockDay').mockRejectedValueOnce(NETWORK_FAILURE)
    await renderDayView()
    await goToTuesday()

    await userEvent.click(button('Bloquear este día'))
    await userEvent.click(button('Sí, bloquear el día'))

    expect(await within(await daySlots()).findByRole('alert')).toHaveTextContent(CONNECTION_FAILED)
    expect(screen.queryByRole('heading', { name: 'Día bloqueado' })).not.toBeInTheDocument()
  })

  it('keeps the day blocked and says why when unblocking it from the day fails', async () => {
    vi.spyOn(InMemoryAgendaRepository.prototype, 'unblockDay').mockRejectedValueOnce(NETWORK_FAILURE)
    await renderDayView({ blockedDates: ['2026-10-24'] })

    await userEvent.click(await screen.findByRole('button', { name: 'Desbloquear día' }))

    expect(await within(await daySlots()).findByRole('alert')).toHaveTextContent(CONNECTION_FAILED)
    expect(screen.getByRole('heading', { name: 'Día bloqueado' })).toBeInTheDocument()
  })

  it('keeps the day in the blocked list and says why when unblocking it from Mi horario fails', async () => {
    vi.spyOn(InMemoryAgendaRepository.prototype, 'unblockDay').mockRejectedValueOnce(NETWORK_FAILURE)
    await openMySchedule(['2026-10-27'])
    const blockedDays = screen.getByRole('region', { name: 'Días que no abres' })

    await userEvent.click(await within(blockedDays).findByRole('button', { name: 'Desbloquear el martes 27 de octubre' }))

    expect(await within(blockedDays).findByRole('alert')).toHaveTextContent(CONNECTION_FAILED)
    expect(within(blockedDays).getByRole('list')).toHaveTextContent('Martes 27 de octubre')
  })

  it('keeps Mi horario and her new hours when saving fails, until she changes them', async () => {
    vi.spyOn(InMemoryAgendaRepository.prototype, 'saveWeeklySchedule').mockRejectedValueOnce(NETWORK_FAILURE)
    await openMySchedule()

    await userEvent.selectOptions(closingTime('Sábado'), '14:00')
    await userEvent.click(button('Guardar horario'))

    expect(await screen.findByRole('alert')).toHaveTextContent(CONNECTION_FAILED)
    expect(screen.getByRole('heading', { level: 2, name: 'Mi horario' })).toBeInTheDocument()
    expect(closingTime('Sábado')).toHaveValue('14:00')

    await userEvent.selectOptions(closingTime('Sábado'), '13:00')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('An order action that fails', () => {
  it('keeps the order on its step and says why when moving it forward fails', async () => {
    vi.spyOn(InMemoryOrdersRepository.prototype, 'updateActiveOrder').mockRejectedValueOnce(NO_ACTIVE_ORDER)
    renderAgendaCalendar()
    await chooseChip(WEDNESDAY, LUCIA_CHIP)

    await userEvent.click(button('Empezar a trabajar'))

    expect(await within(orderDetail()).findByRole('alert')).toHaveTextContent(NO_ACTIVE_ORDER.message)
    expect(currentStep(orderDetail())).toBe('Recibido')
  })

  it('keeps the order open and says why when delivering it fails', async () => {
    vi.spyOn(InMemoryOrdersRepository.prototype, 'updateActiveOrder').mockRejectedValueOnce(NETWORK_FAILURE)
    renderAgendaCalendar()
    await chooseChip('Domingo 25 de octubre', CARLOS_CHIP)

    await userEvent.click(button('Marcar como entregado'))
    await userEvent.click(button('Sí, entregar el pedido'))

    expect(await within(orderDetail()).findByRole('alert')).toHaveTextContent(CONNECTION_FAILED)
    expect(screen.getByRole('status')).toHaveTextContent('')
    expect(chipsIn(await findDay('Domingo 25 de octubre'))).toEqual([CARLOS_CHIP])
  })

  it('keeps the order and says why when cancelling it fails', async () => {
    vi.spyOn(InMemoryOrdersRepository.prototype, 'updateActiveOrder').mockRejectedValueOnce(NETWORK_FAILURE)
    renderAgendaCalendar()
    await chooseChip(WEDNESDAY, LUCIA_CHIP)

    await userEvent.click(button('Cancelar pedido'))
    await userEvent.click(button('Sí, cancelar el pedido'))

    expect(await within(orderDetail()).findByRole('alert')).toHaveTextContent(CONNECTION_FAILED)
    expect(screen.getByRole('status')).toHaveTextContent('')
    expect(chipsIn(await findDay(WEDNESDAY))).toEqual([LUCIA_CHIP])
  })

  it('keeps the new order sheet and what she typed when registering fails, until she changes it', async () => {
    vi.spyOn(InMemoryOrdersRepository.prototype, 'addOrder').mockRejectedValueOnce(APPOINTMENT_HAS_ORDER)
    renderAgendaCalendar({ appointments: APPOINTMENTS_AWAITING_ORDERS })
    await findDay(SATURDAY)
    await userEvent.click(button('Nuevo pedido'))
    await screen.findByRole('group', { name: '¿De qué cita viene?' })

    await userEvent.clear(screen.getByLabelText('Precio final'))
    await userEvent.type(screen.getByLabelText('Precio final'), '280')
    await userEvent.type(screen.getByLabelText('Fecha de entrega'), '2026-10-27')
    await userEvent.click(button('Registrar pedido'))

    expect(await screen.findByRole('alert')).toHaveTextContent(APPOINTMENT_HAS_ORDER.message)
    expect(screen.queryByRole('heading', { name: 'Pedido registrado' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Precio final')).toHaveValue('280')

    await userEvent.type(screen.getByLabelText('Precio final'), '0')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

async function goToTuesday() {
  await userEvent.click(button('Día siguiente'))
  await userEvent.click(button('Día siguiente'))
  await userEvent.click(button('Día siguiente'))
  expect(await dayHeading()).toHaveTextContent('Martes 27 de octubre')
}

async function openMySchedule(blockedDates?: string[]) {
  await renderDayView(blockedDates && { blockedDates })
  await userEvent.click(button('Mi horario'))
  await screen.findByRole('heading', { level: 2, name: 'Mi horario' })
}

function closingTime(weekday: string): HTMLElement {
  return within(screen.getByRole('group', { name: weekday })).getByRole('combobox', { name: 'Cierra' })
}
