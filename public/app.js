const lineupRows = [
  { key: 'ST', label: 'Buteurs', size: 3 },
  { key: 'AM', label: 'Milieux offensifs (MO)', size: 5 },
  { key: 'CM', label: 'Milieux centraux (MC)', size: 5 },
  { key: 'DM', label: 'Milieux défensifs (MDC)', size: 5 },
  { key: 'DF', label: 'Défenseurs (DC)', size: 5 },
  { key: 'GK', label: 'Gardien', size: 1 }
]

const currencyFormatter = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0
})

const deepClone = obj =>
  typeof structuredClone === 'function'
    ? structuredClone(obj)
    : JSON.parse(JSON.stringify(obj))

const defaultState = {
  players: [],
  groups: [],
  lineup: {
    GK: Array(1).fill(null),
    DF: Array(5).fill(null),
    DM: Array(5).fill(null),
    CM: Array(5).fill(null),
    AM: Array(5).fill(null),
    ST: Array(3).fill(null)
  }
}

const DOM = {}
let state = deepClone(defaultState)
let draggedPlayerId = null
let dragSource = null
let activeGroupId = null
let groupDragIndex = null
let saveTimeout = null
let playerFilter = ''
let salarySort = 'none'

document.addEventListener('DOMContentLoaded', init)

async function init () {
  cacheElements()
  bindEvents()
  applyStoredTheme()
  await loadState()
}

function cacheElements () {
  DOM.lineupContainer = document.getElementById('lineupContainer')
  DOM.playerList = document.getElementById('playerList')
  DOM.playerForm = document.getElementById('playerForm')
  DOM.playerSearch = document.getElementById('playerSearch')
  DOM.salarySort = document.getElementById('salarySort')
  DOM.rosterCount = document.getElementById('rosterCount')
  DOM.groupModal = document.getElementById('groupModal')
  DOM.openGroupBtn = document.getElementById('groupManagerBtn')
  DOM.groupList = document.getElementById('groupList')
  DOM.groupDetail = document.getElementById('groupDetail')
  DOM.groupDetailTitle = document.getElementById('groupDetailTitle')
  DOM.groupDetailEmpty = document.getElementById('groupDetailEmpty')
  DOM.groupPlayerList = document.getElementById('groupPlayerList')
  DOM.groupAddPlayerForm = document.getElementById('groupAddPlayerForm')
  DOM.groupCreateForm = document.getElementById('groupCreateForm')
  DOM.deleteGroupBtn = document.getElementById('deleteGroupBtn')
  DOM.themeToggle = document.getElementById('themeToggle')
  DOM.resetLineupBtn = document.getElementById('resetLineupBtn')
  DOM.exportBtn = document.getElementById('exportBtn')
  DOM.importBtn = document.getElementById('importBtn')
  DOM.playerModal = document.getElementById('playerModal')
  DOM.openPlayerModalBtn = document.getElementById('openPlayerModalBtn')
}

function bindEvents () {
  DOM.playerForm?.addEventListener('submit', onAddPlayer)
  DOM.playerSearch?.addEventListener('input', event => {
    playerFilter = event.target.value.toLowerCase()
    renderRoster()
  })
  DOM.salarySort?.addEventListener('change', event => {
    salarySort = event.target.value
    renderRoster()
  })

  DOM.openGroupBtn?.addEventListener('click', () => toggleModal(true))
  DOM.groupModal?.addEventListener('click', event => {
    if (event.target === DOM.groupModal || event.target.closest('[data-close-modal]')) {
      toggleModal(false)
    }
  })

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      toggleModal(false)
      togglePlayerModal(false)
    }
  })

  DOM.groupCreateForm?.addEventListener('submit', onCreateGroup)
  DOM.groupAddPlayerForm?.addEventListener('submit', onAddPlayerToGroup)
  DOM.deleteGroupBtn?.addEventListener('click', onDeleteGroup)

  DOM.themeToggle?.addEventListener('change', onThemeToggle)

  DOM.resetLineupBtn?.addEventListener('click', () => {
    if (confirm('Réinitialiser complètement la composition ?')) {
      Object.keys(state.lineup).forEach(key => {
        state.lineup[key] = state.lineup[key].map(() => null)
      })
      notifyStateChange()
    }
  })

  DOM.playerList?.addEventListener('dragover', event => {
    if (!draggedPlayerId) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
  })
  DOM.playerList?.addEventListener('drop', event => {
    if (!draggedPlayerId) return
    event.preventDefault()
    const playerId = event.dataTransfer.getData('text/plain') || draggedPlayerId
    if (playerId) {
      unassignPlayer(playerId)
      notifyStateChange()
    }
  })

  DOM.groupPlayerList?.addEventListener('dragover', handleGroupListDragOver)
  DOM.groupPlayerList?.addEventListener('drop', handleGroupListDrop)

  DOM.exportBtn?.addEventListener('click', onExportState)
  DOM.importBtn?.addEventListener('click', onImportState)

  DOM.openPlayerModalBtn?.addEventListener('click', () => togglePlayerModal(true))
  DOM.playerModal?.addEventListener('click', event => {
    if (event.target === DOM.playerModal || event.target.closest('[data-close-player-modal]')) {
      togglePlayerModal(false)
    }
  })
}

async function loadState () {
  try {
    const response = await fetch('/api/load')
    if (!response.ok) throw new Error('load failed')
    const payload = await response.json()
    state = {
      players: normalizePlayers(payload.players ?? []),
      groups: payload.groups ?? [],
      lineup: normalizeLineup(payload.lineup)
    }
  } catch (error) {
    console.error('Erreur chargement:', error)
    state = deepClone(defaultState)
  }
  state.players = normalizePlayers(state.players)
  renderAll()
}

function renderAll () {
  renderLineup()
  renderRoster()
  renderGroupList()
  renderGroupDetail()
}

function renderLineup () {
  if (!DOM.lineupContainer) return
  DOM.lineupContainer.innerHTML = ''

  lineupRows.forEach(row => {
    const rowEl = document.createElement('div')
    rowEl.className = 'lineup-row'
    rowEl.dataset.size = row.size

    const label = document.createElement('div')
    label.className = 'lineup-label'
    label.textContent = row.label
    rowEl.appendChild(label)

    const slots = state.lineup[row.key] ?? Array(row.size).fill(null)
    slots.forEach((playerId, index) => {
      const slot = document.createElement('div')
      slot.className = 'lineup-slot'
      slot.dataset.lineKey = row.key
      slot.dataset.slotIndex = index

      slot.addEventListener('dragover', event => {
        if (!draggedPlayerId) return
        event.preventDefault()
        slot.classList.add('drag-over')
      })

      slot.addEventListener('dragleave', () => {
        slot.classList.remove('drag-over')
      })

      slot.addEventListener('drop', event => {
        event.preventDefault()
        slot.classList.remove('drag-over')
        const incomingId = event.dataTransfer.getData('text/plain') || draggedPlayerId
        if (!incomingId) return
        assignPlayerToSlot(row.key, index, incomingId)
        notifyStateChange()
      })

      if (playerId) {
        const player = getPlayer(playerId)
        if (player) {
          slot.appendChild(createSlotPlayer(player, row.key, index))
        } else {
          slot.appendChild(createPlaceholder())
        }
      } else {
        slot.appendChild(createPlaceholder())
      }

      rowEl.appendChild(slot)
    })
    DOM.lineupContainer.appendChild(rowEl)
  })
}

function createPlaceholder () {
  const placeholder = document.createElement('span')
  placeholder.className = 'slot-placeholder'
  placeholder.textContent = 'Glissez un joueur'
  return placeholder
}

function createSlotPlayer (player, lineKey, slotIndex) {
  const wrapper = document.createElement('div')
  wrapper.className = 'slot-player'
  wrapper.draggable = true

  const info = document.createElement('div')
  info.style.display = 'flex'
  info.style.flexDirection = 'column'
  info.innerHTML = `<strong>${player.name}</strong><small>${player.role ?? 'Joueur'}</small>`

  const actions = document.createElement('div')
  const removeBtn = document.createElement('button')
  removeBtn.className = 'remove-slot'
  removeBtn.setAttribute('aria-label', 'Retirer du terrain')
  removeBtn.innerHTML = '&times;'
  removeBtn.addEventListener('click', () => {
    state.lineup[lineKey][slotIndex] = null
    notifyStateChange()
  })

  actions.appendChild(removeBtn)

  wrapper.appendChild(info)
  wrapper.appendChild(actions)

  wrapper.addEventListener('dragstart', event => {
    draggedPlayerId = player.id
    dragSource = { type: 'lineup', lineKey, slotIndex }
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', player.id)
    wrapper.classList.add('dragging')
  })

  wrapper.addEventListener('dragend', () => {
    wrapper.classList.remove('dragging')
    draggedPlayerId = null
    dragSource = null
  })

  return wrapper
}

function renderRoster () {
  if (!DOM.playerList) return
  DOM.playerList.innerHTML = ''

  const filtered = state.players.filter(player =>
    player.name.toLowerCase().includes(playerFilter)
  )

  const playersToRender = [...filtered]
  if (salarySort === 'asc') {
    playersToRender.sort(
      (a, b) => normalizeSalaryValue(a.salary) - normalizeSalaryValue(b.salary)
    )
  } else if (salarySort === 'desc') {
    playersToRender.sort(
      (a, b) => normalizeSalaryValue(b.salary) - normalizeSalaryValue(a.salary)
    )
  }

  playersToRender.forEach(player => {
    const card = document.createElement('div')
    card.className = 'player-card'
    card.draggable = true

    const info = document.createElement('div')
    info.className = 'player-info'

    const name = document.createElement('span')
    name.className = 'player-name'
    name.textContent = player.name

    const tags = document.createElement('span')
    tags.className = 'player-tag'
    tags.textContent = player.role ?? 'Polyvalent'

    info.appendChild(name)
    info.appendChild(tags)

    const salary = document.createElement('span')
    salary.className = 'player-salary'
    salary.textContent = formatSalary(player.salary)
    info.appendChild(salary)

    const status = document.createElement('span')
    status.className = 'on-field'
    if (isPlayerAssigned(player.id)) {
      status.textContent = 'Sur le terrain'
    } else {
      status.textContent = 'Disponible'
      status.style.color = 'var(--muted)'
    }

    const actions = document.createElement('div')
    actions.className = 'player-actions'
    const deleteBtn = document.createElement('button')
    deleteBtn.className = 'ghost-btn ghost-danger'
    deleteBtn.type = 'button'
    deleteBtn.textContent = 'Supprimer'
    deleteBtn.addEventListener('click', event => {
      event.stopPropagation()
      deletePlayer(player.id)
    })

    actions.appendChild(status)
    actions.appendChild(deleteBtn)

    card.appendChild(info)
    card.appendChild(actions)

    card.addEventListener('dragstart', event => {
      draggedPlayerId = player.id
      dragSource = { type: 'roster' }
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', player.id)
      card.classList.add('dragging')
    })

    card.addEventListener('dragend', () => {
      card.classList.remove('dragging')
      draggedPlayerId = null
      dragSource = null
    })

    DOM.playerList.appendChild(card)
  })

  const count = state.players.length
  if (DOM.rosterCount) {
    DOM.rosterCount.textContent = `${count} joueur${count > 1 ? 's' : ''}`
  }
}

function renderGroupList () {
  if (!DOM.groupList) return
  DOM.groupList.innerHTML = ''

  if (!state.groups.length) {
    const emptyItem = document.createElement('li')
    emptyItem.className = 'empty-state'
    emptyItem.textContent = 'Aucun groupe. Ajoutez-en un !'
    DOM.groupList.appendChild(emptyItem)
    return
  }

  state.groups.forEach(group => {
    const item = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    button.classList.toggle('active', group.id === activeGroupId)
    button.addEventListener('click', () => {
      activeGroupId = group.id
      renderGroupList()
      renderGroupDetail()
    })
    const label = document.createElement('span')
    label.className = 'group-name'
    label.textContent = group.name
    const count = document.createElement('span')
    count.className = 'group-count'
    count.textContent = `${group.playerOrder.length}`
    button.appendChild(label)
    button.appendChild(count)
    item.appendChild(button)
    DOM.groupList.appendChild(item)
  })
}

function renderGroupDetail () {
  const group = state.groups.find(g => g.id === activeGroupId)
  if (!group) {
    DOM.groupDetail?.classList.add('hidden')
    DOM.groupDetailEmpty?.classList.remove('hidden')
    updateGroupPlayerSelect()
    return
  }

  DOM.groupDetail?.classList.remove('hidden')
  DOM.groupDetailEmpty?.classList.add('hidden')
  DOM.groupDetailTitle.textContent = group.name
  DOM.groupPlayerList.innerHTML = ''

  group.playerOrder = group.playerOrder.filter(pid => !!getPlayer(pid))

  if (!group.playerOrder.length) {
    const empty = document.createElement('li')
    empty.className = 'empty-state'
    empty.textContent = 'Ajoutez des joueurs à ce groupe.'
    DOM.groupPlayerList.appendChild(empty)
  } else {
    group.playerOrder.forEach((playerId, index) => {
      const player = getPlayer(playerId)
      if (!player) return
      const item = document.createElement('li')
      item.className = 'group-player'
      item.draggable = true
      item.dataset.index = index
      item.innerHTML = `
        <span>${index + 1}. ${player.name}</span>
        <div class="group-player-actions">
          <button class="ghost-btn ghost-danger" data-remove>&times;</button>
        </div>
      `

      item.addEventListener('dragstart', event => {
        groupDragIndex = index
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', String(index))
        item.classList.add('dragging')
      })
      item.addEventListener('dragend', () => {
        groupDragIndex = null
        item.classList.remove('dragging')
      })
      item.addEventListener('dragover', event => {
        event.preventDefault()
      })
      item.addEventListener('drop', event => {
        event.preventDefault()
        const from = Number(event.dataTransfer.getData('text/plain'))
        const to = Number(item.dataset.index)
        reorderGroupPlayers(group.id, from, to)
      })

      item.querySelector('[data-remove]')?.addEventListener('click', () => {
        group.playerOrder.splice(index, 1)
        notifyStateChange()
        renderGroupDetail()
      })

      DOM.groupPlayerList.appendChild(item)
    })

  }

  updateGroupPlayerSelect(group)
}

function updateGroupPlayerSelect (group = null) {
  if (!DOM.groupAddPlayerForm) return
  const select = DOM.groupAddPlayerForm.querySelector('select')
  if (!select) return

  const activeGroup = group ?? state.groups.find(g => g.id === activeGroupId)
  select.innerHTML = '<option value="" disabled selected>Choisir un joueur</option>'

  state.players.forEach(player => {
    if (activeGroup && activeGroup.playerOrder.includes(player.id)) return
    const option = document.createElement('option')
    option.value = player.id
    option.textContent = player.name
    select.appendChild(option)
  })
}

function reorderGroupPlayers (groupId, from, to) {
  const group = state.groups.find(g => g.id === groupId)
  if (!group) return
  if (Number.isNaN(from) || Number.isNaN(to)) return
  const [moved] = group.playerOrder.splice(from, 1)
  if (moved === undefined) return
  const targetIndex = Math.max(0, Math.min(to, group.playerOrder.length))
  group.playerOrder.splice(targetIndex, 0, moved)
  notifyStateChange()
  renderGroupDetail()
}

function handleGroupListDragOver (event) {
  if (groupDragIndex === null) return
  event.preventDefault()
}

function handleGroupListDrop (event) {
  if (groupDragIndex === null) return
  if (event.target.closest('.group-player')) return
  event.preventDefault()
  const group = state.groups.find(g => g.id === activeGroupId)
  if (!group) return
  reorderGroupPlayers(group.id, groupDragIndex, group.playerOrder.length)
  groupDragIndex = null
}

async function onExportState () {
  if (!window.electronAPI?.exportState) {
    alert('Export disponible uniquement dans l’application Electron.')
    return
  }
  try {
    const result = await window.electronAPI.exportState(state)
    if (!result || result.canceled) return
    alert(`Lineup sauvegardée:\n${result.filePath}`)
  } catch (error) {
    console.error('Erreur export JSON:', error)
    alert('Impossible de sauvegarder le fichier.')
  }
}

async function onImportState () {
  if (!window.electronAPI?.importState) {
    alert('Import disponible uniquement dans l’application Electron.')
    return
  }
  if (!confirm('Importer une sauvegarde remplacera l’état actuel. Continuer ?')) {
    return
  }
  try {
    const payload = await window.electronAPI.importState()
    if (!payload) return
    const validation = validateImportedState(payload)
    if (!validation.valid) {
      alert(`Fichier incompatible :\n${validation.errors.join('\n')}`)
      return
    }
    state = validation.data
    state.players = normalizePlayers(state.players)
    notifyStateChange()
    alert('Sauvegarde importée avec succès.')
  } catch (error) {
    console.error('Erreur import JSON:', error)
    alert('Impossible d’importer ce fichier.')
  }
}

function onAddPlayer (event) {
  event.preventDefault()
  const formData = new FormData(DOM.playerForm)
  const name = formData.get('name')?.trim()
  if (!name) return
  const role = formData.get('role') || 'Polyvalent'
  const salary = normalizeSalaryValue(formData.get('salary'))

  state.players.push({
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`,
    name,
    role,
    salary
  })

  DOM.playerForm.reset()
  togglePlayerModal(false)
  notifyStateChange()
}

function onCreateGroup (event) {
  event?.preventDefault?.()
  if (!DOM.groupCreateForm) return
  const formData = new FormData(DOM.groupCreateForm)
  const name = formData.get('groupName')?.trim()
  if (!name) return
  const group = {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`,
    name: name.trim(),
    playerOrder: []
  }
  state.groups.push(group)
  activeGroupId = group.id
  DOM.groupCreateForm.reset()
  notifyStateChange()
  renderGroupList()
  renderGroupDetail()
}

function onAddPlayerToGroup (event) {
  event.preventDefault()
  const group = state.groups.find(g => g.id === activeGroupId)
  if (!group) return
  const formData = new FormData(DOM.groupAddPlayerForm)
  const playerId = formData.get('playerId')
  if (!playerId) return
  if (!group.playerOrder.includes(playerId)) {
    group.playerOrder.push(playerId)
    DOM.groupAddPlayerForm.reset()
    notifyStateChange()
    renderGroupDetail()
  }
}

function onDeleteGroup () {
  if (!activeGroupId) return
  const group = state.groups.find(g => g.id === activeGroupId)
  if (!group) return
  if (confirm(`Supprimer le groupe "${group.name}" ?`)) {
    state.groups = state.groups.filter(g => g.id !== activeGroupId)
    activeGroupId = null
    notifyStateChange()
    renderGroupList()
    renderGroupDetail()
  }
}

function assignPlayerToSlot (lineKey, slotIndex, playerId) {
  if (!state.lineup[lineKey]) return

  removePlayerFromLineup(playerId)
  state.lineup[lineKey][slotIndex] = playerId

  if (dragSource?.type === 'lineup') {
    const { lineKey: fromKey, slotIndex: fromIndex } = dragSource
    if (state.lineup[fromKey] && state.lineup[fromKey][fromIndex] === playerId) {
      state.lineup[fromKey][fromIndex] = null
    }
  }

  renderLineup()
  renderRoster()
}

function unassignPlayer (playerId) {
  removePlayerFromLineup(playerId)
  renderLineup()
  renderRoster()
}

function removePlayerFromLineup (playerId) {
  Object.keys(state.lineup).forEach(key => {
    state.lineup[key] = state.lineup[key].map(id => (id === playerId ? null : id))
  })
}

function isPlayerAssigned (playerId) {
  return Object.values(state.lineup).some(slots => slots.includes(playerId))
}

function getPlayer (playerId) {
  return state.players.find(player => player.id === playerId)
}

function deletePlayer (playerId) {
  const player = getPlayer(playerId)
  if (!player) return
  if (
    !confirm(`Êtes-vous sûr de supprimer ${player.name} ? Cette action est définitive.`)
  ) {
    return
  }
  removePlayerFromLineup(playerId)
  state.groups.forEach(group => {
    group.playerOrder = group.playerOrder.filter(id => id !== playerId)
  })
  state.players = state.players.filter(p => p.id !== playerId)
  notifyStateChange()
}

function normalizePlayers (players = []) {
  if (!Array.isArray(players)) return []
  return players
    .filter(player => player && typeof player === 'object' && typeof player.id === 'string')
    .map(player => {
      const name = typeof player.name === 'string' ? player.name.trim() : ''
      return {
        ...player,
        name,
        role: typeof player.role === 'string' ? player.role : 'Polyvalent',
        salary: normalizeSalaryValue(player.salary)
      }
    })
    .filter(player => player.name)
}

function normalizeLineup (incoming = {}) {
  const normalized = {}
  Object.entries(defaultState.lineup).forEach(([key, template]) => {
    const source = Array.isArray(incoming[key]) ? incoming[key] : []
    const next = template.map((_, index) => source[index] ?? null)
    normalized[key] = next
  })
  return normalized
}

function normalizeSalaryValue (value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric < 0) return 0
  return Math.round(numeric)
}

function formatSalary (value) {
  const amount = normalizeSalaryValue(value)
  return `${currencyFormatter.format(amount)} / mois`
}

function validateImportedState (payload) {
  const errors = []
  if (!payload || typeof payload !== 'object') {
    errors.push('Structure JSON invalide.')
    return { valid: false, errors }
  }

  const sanitized = {
    players: [],
    groups: [],
    lineup: normalizeLineup(payload.lineup)
  }

  if (!Array.isArray(payload.players)) {
    errors.push('Le champ "players" est manquant ou invalide.')
  } else {
    const seenIds = new Set()
    payload.players.forEach((player, index) => {
      if (!player || typeof player !== 'object') {
        errors.push(`Joueur #${index + 1} est invalide.`)
        return
      }
      if (typeof player.id !== 'string' || !player.id.trim()) {
        errors.push(`Joueur #${index + 1} sans identifiant.`)
        return
      }
      if (seenIds.has(player.id)) {
        errors.push(`Identifiant joueur dupliqué: ${player.id}`)
        return
      }
      if (typeof player.name !== 'string' || !player.name.trim()) {
        errors.push(`Joueur ${player.id} sans nom valide.`)
        return
      }
      seenIds.add(player.id)
      sanitized.players.push({
        id: player.id,
        name: player.name.trim(),
        role: typeof player.role === 'string' ? player.role : 'Polyvalent',
        salary: normalizeSalaryValue(player.salary)
      })
    })
  }

  const playerIds = new Set(sanitized.players.map(p => p.id))

  if (payload.groups !== undefined) {
    if (!Array.isArray(payload.groups)) {
      errors.push('Le champ "groups" doit être un tableau.')
    } else {
      payload.groups.forEach((group, index) => {
        if (!group || typeof group !== 'object') {
          errors.push(`Groupe #${index + 1} est invalide.`)
          return
        }
        if (typeof group.id !== 'string' || !group.id.trim()) {
          errors.push(`Groupe #${index + 1} sans identifiant.`)
          return
        }
        if (typeof group.name !== 'string' || !group.name.trim()) {
          errors.push(`Groupe ${group.id} sans nom valide.`)
          return
        }
        const order = Array.isArray(group.playerOrder) ? group.playerOrder.filter(pid => playerIds.has(pid)) : []
        sanitized.groups.push({ id: group.id, name: group.name, playerOrder: order })
      })
    }
  }

  Object.keys(sanitized.lineup).forEach(key => {
    sanitized.lineup[key] = sanitized.lineup[key].map(pid => (playerIds.has(pid) ? pid : null))
  })

  return {
    valid: errors.length === 0,
    data: errors.length === 0 ? deepClone(sanitized) : null,
    errors
  }
}

function notifyStateChange () {
  renderRoster()
  renderLineup()
  renderGroupList()
  renderGroupDetail()
  scheduleSave()
}

function scheduleSave () {
  clearTimeout(saveTimeout)
  saveTimeout = setTimeout(persistState, 400)
}

async function persistState () {
  try {
    await fetch('/api/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state)
    })
  } catch (error) {
    console.error('Erreur sauvegarde:', error)
  }
}

function toggleModal (show) {
  if (!DOM.groupModal) return
  DOM.groupModal.classList.toggle('visible', show)
  DOM.groupModal.setAttribute('aria-hidden', show ? 'false' : 'true')
}

function togglePlayerModal (show) {
  if (!DOM.playerModal) return
  DOM.playerModal.classList.toggle('visible', show)
  DOM.playerModal.setAttribute('aria-hidden', show ? 'false' : 'true')
  if (!show) {
    DOM.playerForm?.reset()
  }
}

function onThemeToggle (event) {
  const isLight = event.target.checked
  document.body.classList.toggle('theme-light', isLight)
  document.body.classList.toggle('theme-dark', !isLight)
  localStorage.setItem('fmPlannerTheme', isLight ? 'light' : 'dark')
}

function applyStoredTheme () {
  const stored = localStorage.getItem('fmPlannerTheme') || 'dark'
  const isLight = stored === 'light'
  document.body.classList.toggle('theme-light', isLight)
  document.body.classList.toggle('theme-dark', !isLight)
  if (DOM.themeToggle) {
    DOM.themeToggle.checked = isLight
  }
}
