package telemetry

import "sort"

const DefaultMaxPoints = 500

func Downsample[T any](items []T, maxPoints int, isImportant func(i int) bool) ([]T, bool) {
	n := len(items)
	if maxPoints <= 0 || n <= maxPoints {
		return items, false
	}
	if maxPoints == 1 {
		return []T{items[0]}, true
	}
	if maxPoints == 2 {
		return []T{items[0], items[n-1]}, true
	}

	selected := make(map[int]struct{}, maxPoints)
	selected[0] = struct{}{}
	selected[n-1] = struct{}{}

	if isImportant != nil {
		important := make([]int, 0)
		for i := 1; i < n-1; i++ {
			if isImportant(i) {
				important = append(important, i)
			}
		}
		budget := maxPoints - 2
		if len(important) <= budget {
			for _, idx := range important {
				selected[idx] = struct{}{}
			}
		} else {
			step := float64(len(important)-1) / float64(budget-1)
			for k := 0; k < budget; k++ {
				pos := int(float64(k)*step + 0.5)
				if pos >= len(important) {
					pos = len(important) - 1
				}
				selected[important[pos]] = struct{}{}
			}
		}
	}

	remaining := maxPoints - len(selected)
	if remaining > 0 {
		step := float64(n-1) / float64(remaining+1)
		for k := 1; k <= remaining; k++ {
			idx := int(float64(k)*step + 0.5)
			if idx <= 0 {
				idx = 1
			}
			if idx >= n-1 {
				idx = n - 2
			}
			if _, exists := selected[idx]; exists {
				for delta := 1; delta < n; delta++ {
					if idx+delta < n-1 {
						if _, ok := selected[idx+delta]; !ok {
							idx += delta
							break
						}
					}
					if idx-delta > 0 {
						if _, ok := selected[idx-delta]; !ok {
							idx -= delta
							break
						}
					}
				}
			}
			selected[idx] = struct{}{}
		}
	}

	indices := make([]int, 0, len(selected))
	for idx := range selected {
		indices = append(indices, idx)
	}
	sort.Ints(indices)

	out := make([]T, 0, len(indices))
	for _, idx := range indices {
		out = append(out, items[idx])
	}
	return out, true
}
