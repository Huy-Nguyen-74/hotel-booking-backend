exports.up = (pgm) => {
    pgm.sql('DELETE FROM payments_v2 WHERE id = 1');

    pgm.addColumn('payments_v2', {
        idempotency_key : {type: 'VARCHAR(255)', unique: true, notNull: true}
    });

    pgm.addConstraint('payments_v2', 'id_currency_unique', {
        unique: ['id', 'currency']
    });
};

exports.down = (pgm) => {
    pgm.dropColumn('payments_v2', 'idempotency_key');
    pgm.dropConstraint('payments_v2', 'id_currency_unique');
};

