package core

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

// buildLinearTemplate creates a chain: 1 -> 2 -> … -> n
func buildLinearTemplate(n int) JobGraphTemplate {
	t := InitJobTemplate("linear")
	for i := 1; i <= n; i++ {
		t.AddOpTemplate(OpTemplate{
			ID:    OpTemplateID(i),
			Name:  "op",
			Modes: []ProcessingOption{{MachineType: 1, ProcessingTime: time.Second}},
		})
	}
	for i := 1; i < n; i++ {
		t.AddEdge(OpTemplateID(i), OpTemplateID(i+1))
	}
	return t
}

// ─────────────────────────────────────────────────────────────────────────────
// TestInitJobtemplate
// ─────────────────────────────────────────────────────────────────────────────

func TestInitJobtemplate(main *testing.T) {
	main.Run("SetsName", func(t *testing.T) {
		// Arrange
		name := "my-job"

		// Act
		tmpl := InitJobTemplate(name)

		// Assert
		assert.Equal(t, name, tmpl.Name)
	})

	main.Run("OpsMapInitialized", func(t *testing.T) {
		// Act
		tmpl := InitJobTemplate("x")

		// Assert
		assert.NotNil(t, tmpl.Ops)
	})

	main.Run("EdgesSliceInitialized", func(t *testing.T) {
		// Act
		tmpl := InitJobTemplate("x")

		// Assert
		assert.NotNil(t, tmpl.Edges)
	})

	main.Run("EmptyName", func(t *testing.T) {
		// Act
		tmpl := InitJobTemplate("")

		// Assert
		assert.Equal(t, "", tmpl.Name)
	})
}

// ─────────────────────────────────────────────────────────────────────────────
// TestAddOpTemplate
// ─────────────────────────────────────────────────────────────────────────────

func TestAddOpTemplate(main *testing.T) {
	main.Run("StoresOp", func(t *testing.T) {
		// Arrange
		tmpl := InitJobTemplate("t")
		op := OpTemplate{
			ID:    1,
			Name:  "cut",
			Modes: []ProcessingOption{{MachineType: 2, ProcessingTime: 5 * time.Second}},
		}

		// Act
		tmpl.AddOpTemplate(op)

		// Assert
		got, ok := tmpl.Ops[1]
		require.True(t, ok, "op with ID 1 should be in Ops map")
		assert.Equal(t, op, got)
	})

	main.Run("OverwritesSameID", func(t *testing.T) {
		// Arrange
		tmpl := InitJobTemplate("t")
		tmpl.AddOpTemplate(OpTemplate{ID: 1, Name: "first"})

		// Act
		tmpl.AddOpTemplate(OpTemplate{ID: 1, Name: "second"})

		// Assert
		assert.Equal(t, "second", tmpl.Ops[1].Name)
	})

	main.Run("MultipleOps", func(t *testing.T) {
		// Arrange
		tmpl := InitJobTemplate("t")

		// Act
		for i := OpTemplateID(1); i <= 5; i++ {
			tmpl.AddOpTemplate(OpTemplate{ID: i})
		}

		// Assert
		assert.Len(t, tmpl.Ops, 5)
	})
}

// ─────────────────────────────────────────────────────────────────────────────
// TestAddEdge
// ─────────────────────────────────────────────────────────────────────────────

func TestAddEdge(main *testing.T) {
	main.Run("AddsEdge", func(t *testing.T) {
		// Arrange
		tmpl := InitJobTemplate("t")

		// Act
		tmpl.AddEdge(1, 2)

		// Assert
		require.Len(t, tmpl.Edges, 1)
		assert.Equal(t, OpTemplateID(1), tmpl.Edges[0].From)
		assert.Equal(t, OpTemplateID(2), tmpl.Edges[0].To)
	})

	main.Run("MultipleEdges", func(t *testing.T) {
		// Arrange
		tmpl := InitJobTemplate("t")

		// Act
		tmpl.AddEdge(1, 2)
		tmpl.AddEdge(2, 3)
		tmpl.AddEdge(1, 3)

		// Assert
		assert.Len(t, tmpl.Edges, 3)
	})

	main.Run("SelfLoopStored", func(t *testing.T) {
		// Arrange
		tmpl := InitJobTemplate("t")

		// Act — AddEdge itself does not validate; self-loop should be stored
		tmpl.AddEdge(1, 1)

		// Assert
		assert.Len(t, tmpl.Edges, 1)
	})

	main.Run("DuplicateEdgesStored", func(t *testing.T) {
		// Arrange
		tmpl := InitJobTemplate("t")

		// Act — AddEdge is append-only; duplicates are allowed
		tmpl.AddEdge(1, 2)
		tmpl.AddEdge(1, 2)

		// Assert
		assert.Len(t, tmpl.Edges, 2)
	})
}

// ─────────────────────────────────────────────────────────────────────────────
// TestAnalyzeOperationsTopology
// ─────────────────────────────────────────────────────────────────────────────

func TestAnalyzeOperationsTopology(main *testing.T) {
	main.Run("Valid", func(t *testing.T) {
		t.Run("EmptyTemplate", func(t *testing.T) {
			tmpl := InitJobTemplate("empty")

			res := tmpl.analyzeOperationsTopology()

			assert.Empty(t, res.UnknownEdgeOps)
			assert.Empty(t, res.DuplicateEdges)
			assert.Empty(t, res.Cycles)
		})

		t.Run("SingleOpNoEdges", func(t *testing.T) {
			tmpl := InitJobTemplate("t")
			tmpl.AddOpTemplate(OpTemplate{ID: 1})

			res := tmpl.analyzeOperationsTopology()

			assert.Empty(t, res.UnknownEdgeOps)
			assert.Empty(t, res.DuplicateEdges)
			assert.Empty(t, res.Cycles)
		})

		t.Run("LinearChain", func(t *testing.T) {
			tmpl := buildLinearTemplate(4)

			res := tmpl.analyzeOperationsTopology()

			assert.Empty(t, res.UnknownEdgeOps)
			assert.Empty(t, res.DuplicateEdges)
			assert.Empty(t, res.Cycles)
		})

		t.Run("DiamondDAG", func(t *testing.T) {
			// diamond: 1 -> {2,3} -> 4
			tmpl := InitJobTemplate("diamond")
			for i := OpTemplateID(1); i <= 4; i++ {
				tmpl.AddOpTemplate(OpTemplate{ID: i})
			}
			tmpl.AddEdge(1, 2)
			tmpl.AddEdge(1, 3)
			tmpl.AddEdge(2, 4)
			tmpl.AddEdge(3, 4)

			res := tmpl.analyzeOperationsTopology()

			assert.Empty(t, res.UnknownEdgeOps)
			assert.Empty(t, res.DuplicateEdges)
			assert.Empty(t, res.Cycles)
		})

		t.Run("MultipleRoots", func(t *testing.T) {
			// two sources converge: 1 -> 3, 2 -> 3
			tmpl := InitJobTemplate("multi-root")
			for i := OpTemplateID(1); i <= 3; i++ {
				tmpl.AddOpTemplate(OpTemplate{ID: i})
			}
			tmpl.AddEdge(1, 3)
			tmpl.AddEdge(2, 3)

			res := tmpl.analyzeOperationsTopology()

			assert.Empty(t, res.UnknownEdgeOps)
			assert.Empty(t, res.DuplicateEdges)
			assert.Empty(t, res.Cycles)
		})

		t.Run("LongChain100Nodes", func(t *testing.T) {
			tmpl := buildLinearTemplate(100)

			res := tmpl.analyzeOperationsTopology()

			assert.Empty(t, res.UnknownEdgeOps)
			assert.Empty(t, res.DuplicateEdges)
			assert.Empty(t, res.Cycles)
		})
	})

	main.Run("InvalidEdges", func(t *testing.T) {
		t.Run("MissingFromNode", func(t *testing.T) {
			tmpl := InitJobTemplate("t")
			tmpl.AddOpTemplate(OpTemplate{ID: 2})
			tmpl.AddEdge(1, 2) // ID 1 does not exist

			res := tmpl.analyzeOperationsTopology()

			require.Len(t, res.UnknownEdgeOps, 1)
			assert.Equal(t, UnknownEdgeOpError{
				EdgeIndex:   0,
				From:        1,
				To:          2,
				MissingFrom: true,
				MissingTo:   false,
			}, res.UnknownEdgeOps[0])
		})

		t.Run("MissingToNode", func(t *testing.T) {
			tmpl := InitJobTemplate("t")
			tmpl.AddOpTemplate(OpTemplate{ID: 1})
			tmpl.AddEdge(1, 99) // ID 99 does not exist

			res := tmpl.analyzeOperationsTopology()

			require.Len(t, res.UnknownEdgeOps, 1)
			assert.Equal(t, UnknownEdgeOpError{
				EdgeIndex:   0,
				From:        1,
				To:          99,
				MissingFrom: false,
				MissingTo:   true,
			}, res.UnknownEdgeOps[0])
		})

		t.Run("BothNodesMissing", func(t *testing.T) {
			tmpl := InitJobTemplate("t")
			tmpl.AddEdge(10, 20) // neither 10 nor 20 exists

			res := tmpl.analyzeOperationsTopology()

			require.Len(t, res.UnknownEdgeOps, 1)
			assert.Equal(t, UnknownEdgeOpError{
				EdgeIndex:   0,
				From:        10,
				To:          20,
				MissingFrom: true,
				MissingTo:   true,
			}, res.UnknownEdgeOps[0])
		})

		t.Run("DuplicateEdges", func(t *testing.T) {
			tmpl := InitJobTemplate("t")
			tmpl.AddOpTemplate(OpTemplate{ID: 1})
			tmpl.AddOpTemplate(OpTemplate{ID: 2})
			tmpl.AddOpTemplate(OpTemplate{ID: 3})
			tmpl.AddEdge(1, 2) // index 0
			tmpl.AddEdge(2, 3) // index 1
			tmpl.AddEdge(1, 2) // index 2
			tmpl.AddEdge(1, 2) // index 3

			res := tmpl.analyzeOperationsTopology()

			assert.Empty(t, res.UnknownEdgeOps)
			assert.Empty(t, res.Cycles)
			assert.Equal(t, []DuplicateEdgeError{
				{From: 1, To: 2, EdgeIndices: []int{0, 2, 3}},
			}, res.DuplicateEdges)
		})
	})

	main.Run("Cycles", func(t *testing.T) {
		t.Run("SelfLoop", func(t *testing.T) {
			tmpl := InitJobTemplate("t")
			tmpl.AddOpTemplate(OpTemplate{ID: 1})
			tmpl.AddEdge(1, 1)

			res := tmpl.analyzeOperationsTopology()

			assert.Equal(t, [][]OpTemplateID{{1}}, res.Cycles)
		})

		t.Run("TwoNodeCycle", func(t *testing.T) {
			tmpl := InitJobTemplate("t")
			tmpl.AddOpTemplate(OpTemplate{ID: 1})
			tmpl.AddOpTemplate(OpTemplate{ID: 2})
			tmpl.AddEdge(1, 2)
			tmpl.AddEdge(2, 1)

			res := tmpl.analyzeOperationsTopology()

			assert.Equal(t, [][]OpTemplateID{{1, 2}}, res.Cycles)
		})

		t.Run("ThreeNodeCycle", func(t *testing.T) {
			// 1 -> 2 -> 3 -> 1
			tmpl := InitJobTemplate("t")
			for i := OpTemplateID(1); i <= 3; i++ {
				tmpl.AddOpTemplate(OpTemplate{ID: i})
			}
			tmpl.AddEdge(1, 2)
			tmpl.AddEdge(2, 3)
			tmpl.AddEdge(3, 1)

			res := tmpl.analyzeOperationsTopology()

			assert.Equal(t, [][]OpTemplateID{{1, 2, 3}}, res.Cycles)
		})

		t.Run("CycleWithExtraNodes", func(t *testing.T) {
			// node 4 is a valid source; nodes 1->2->3->1 form a cycle; node 5 is a sink
			tmpl := InitJobTemplate("t")
			for i := OpTemplateID(1); i <= 5; i++ {
				tmpl.AddOpTemplate(OpTemplate{ID: i})
			}
			tmpl.AddEdge(4, 1)
			tmpl.AddEdge(1, 2)
			tmpl.AddEdge(2, 3)
			tmpl.AddEdge(3, 1)
			tmpl.AddEdge(3, 5)

			res := tmpl.analyzeOperationsTopology()

			assert.Equal(t, [][]OpTemplateID{{1, 2, 3}}, res.Cycles)
		})

		t.Run("MultipleDisjointSCCsAndSelfLoop", func(t *testing.T) {
			// SCC 1: {1, 2}
			// SCC 2: {4} (self-loop)
			// SCC 3: {5, 6, 7}
			// Acyclic nodes: 3, 8
			tmpl := InitJobTemplate("multi-scc")
			for i := OpTemplateID(1); i <= 8; i++ {
				tmpl.AddOpTemplate(OpTemplate{ID: i})
			}
			tmpl.AddEdge(1, 2)
			tmpl.AddEdge(2, 1)
			tmpl.AddEdge(2, 3)
			tmpl.AddEdge(3, 4)
			tmpl.AddEdge(4, 4)
			tmpl.AddEdge(4, 5)
			tmpl.AddEdge(5, 6)
			tmpl.AddEdge(6, 7)
			tmpl.AddEdge(7, 5)
			tmpl.AddEdge(7, 8)

			res := tmpl.analyzeOperationsTopology()

			assert.Equal(t, [][]OpTemplateID{
				{1, 2},
				{4},
				{5, 6, 7},
			}, res.Cycles)
		})

		t.Run("OverlappingFigureEightCyclesFormSingleSCC", func(t *testing.T) {
			// 1 -> 2 -> 3 -> 1 and 3 -> 4 -> 5 -> 3 share vertex 3 => single SCC {1,2,3,4,5}
			tmpl := InitJobTemplate("figure8")
			for i := OpTemplateID(1); i <= 5; i++ {
				tmpl.AddOpTemplate(OpTemplate{ID: i})
			}
			tmpl.AddEdge(1, 2)
			tmpl.AddEdge(2, 3)
			tmpl.AddEdge(3, 1)
			tmpl.AddEdge(3, 4)
			tmpl.AddEdge(4, 5)
			tmpl.AddEdge(5, 3)

			res := tmpl.analyzeOperationsTopology()

			assert.Equal(t, [][]OpTemplateID{{1, 2, 3, 4, 5}}, res.Cycles)
		})

		t.Run("FindsCyclesEvenWhenInvalidEdgesExist", func(t *testing.T) {
			tmpl := InitJobTemplate("mixed")
			tmpl.AddOpTemplate(OpTemplate{ID: 1})
			tmpl.AddOpTemplate(OpTemplate{ID: 2})
			tmpl.AddEdge(1, 99) // invalid edge
			tmpl.AddEdge(1, 2)
			tmpl.AddEdge(2, 1)

			res := tmpl.analyzeOperationsTopology()

			require.Len(t, res.UnknownEdgeOps, 1)
			assert.Equal(t, OpTemplateID(99), res.UnknownEdgeOps[0].To)
			assert.Equal(t, [][]OpTemplateID{{1, 2}}, res.Cycles)
		})
	})
}
