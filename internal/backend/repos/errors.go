package repos

import (
	"errors"

	"github.com/lib/pq"
)

const pqForeignKeyViolationCode = "23503"

// ErrResourceInUse is returned when deleting a record blocked by a RESTRICT foreign key.
var ErrResourceInUse = errors.New("resource is referenced by existing records")

func IsForeignKeyViolation(err error) bool {
	var pqErr *pq.Error
	return errors.As(err, &pqErr) && pqErr.Code == pqForeignKeyViolationCode
}
