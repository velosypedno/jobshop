package domain

import "errors"

var (
	ErrResourceInUse               = errors.New("resource is referenced by existing records")
	ErrParentFactoryConfigNotFound = errors.New("parent factory config not found")
)
