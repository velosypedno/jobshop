package repos

import (
	"errors"

	"github.com/lib/pq"
)

var ErrResourceInUse = errors.New("resource is referenced by existing records")

func isForeignKeyViolation(err error) bool {
	var pqErr *pq.Error
	return errors.As(err, &pqErr) && pqErr.Code == pqForeignKeyViolationCode
}
