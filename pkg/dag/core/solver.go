package core

type Solver interface {
	Solve(*Problem) Solution
	Type() string
	Name() string
	Description() string
}
