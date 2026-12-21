package telemetry

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDownsample(t *testing.T) {
	items := make([]int, 1000)
	for i := range items {
		items[i] = i
	}

	t.Run("no-op when under maxPoints", func(t *testing.T) {
		out, ds := Downsample(items[:50], 500, nil)
		assert.False(t, ds)
		assert.Len(t, out, 50)
	})

	t.Run("preserves first, last, and important indices within budget", func(t *testing.T) {
		important := map[int]bool{7: true, 42: true, 333: true, 998: true}
		out, ds := Downsample(items, 100, func(i int) bool { return important[i] })
		assert.True(t, ds)
		require.Len(t, out, 100)
		assert.Equal(t, 0, out[0])
		assert.Equal(t, 999, out[len(out)-1])

		seen := make(map[int]bool, len(out))
		for i, v := range out {
			seen[v] = true
			if i > 0 {
				assert.Less(t, out[i-1], v, "output must stay strictly sorted")
			}
		}
		for idx := range important {
			assert.True(t, seen[idx], "important index %d must be preserved", idx)
		}
	})
}
