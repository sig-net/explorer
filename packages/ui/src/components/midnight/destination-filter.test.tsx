import type { RequestDestination } from '@sig-net/explorer-api'
import { useState } from 'react'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-react'

import '@/index.css'
import { DestinationFilter } from './destination-filter'

/** The filter with its destination held as the page holds it, each change also handed to `onChange`. */
function Harness({
  onChange,
}: {
  onChange: (destination: RequestDestination | undefined) => void
}) {
  const [destination, setDestination] = useState<RequestDestination | undefined>(undefined)
  return (
    <DestinationFilter
      destination={destination}
      onChange={(next) => {
        setDestination(next)
        onChange(next)
      }}
    />
  )
}

/** The label the destination select shows as its value. */
function shownDestination(): string | null | undefined {
  return document.querySelector('[aria-label="Destination"] [data-slot="select-value"]')
    ?.textContent
}

test('offers All, Ethereum and Tron, and shows All while no destination is chosen', async () => {
  const screen = await render(<Harness onChange={() => undefined} />)
  const select = screen.getByRole('combobox', { name: 'Destination' })
  await expect.poll(shownDestination).toBe('All')
  await select.click()
  const options = screen.getByRole('option')
  await expect.element(options.first()).toBeVisible()
  expect(options.elements().map((option) => option.textContent)).toEqual([
    'All',
    'Ethereum',
    'Tron',
  ])
})

test('hands each choice on, and All as no destination', async () => {
  const onChange = vi.fn<(destination: RequestDestination | undefined) => void>()
  const screen = await render(<Harness onChange={onChange} />)
  const select = screen.getByRole('combobox', { name: 'Destination' })
  for (const [label, destination] of [
    ['Tron', 'tron'],
    ['Ethereum', 'evm'],
    ['All', undefined],
  ] as const) {
    await select.click()
    await screen.getByRole('option', { name: label }).click()
    await expect.poll(shownDestination).toBe(label)
    expect(onChange).toHaveBeenLastCalledWith(destination)
  }
  expect(onChange).toHaveBeenCalledTimes(3)
})
