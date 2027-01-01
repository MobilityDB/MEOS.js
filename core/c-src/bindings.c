/*****************************************************************************
 *
 * This MobilityDB code is provided under The PostgreSQL License.
 * Copyright (c) 2020-2026, Université libre de Bruxelles and MobilityDB
 * contributors
 *
 * Permission to use, copy, modify, and distribute this software and its
 * documentation for any purpose, without fee, and without a written
 * agreement is hereby granted, provided that the above copyright notice and
 * this paragraph and the following two paragraphs appear in all copies.
 *
 * IN NO EVENT SHALL UNIVERSITE LIBRE DE BRUXELLES BE LIABLE TO ANY PARTY FOR
 * DIRECT, INDIRECT, SPECIAL, INCIDENTAL, OR CONSEQUENTIAL DAMAGES, INCLUDING
 * LOST PROFITS, ARISING OUT OF THE USE OF THIS SOFTWARE AND ITS DOCUMENTATION,
 * EVEN IF UNIVERSITE LIBRE DE BRUXELLES HAS BEEN ADVISED OF THE POSSIBILITY
 * OF SUCH DAMAGE.
 *
 * UNIVERSITE LIBRE DE BRUXELLES SPECIFICALLY DISCLAIMS ANY WARRANTIES,
 * INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY
 * AND FITNESS FOR A PARTICULAR PURPOSE. THE SOFTWARE PROVIDED HEREUNDER IS ON
 * AN "AS IS" BASIS, AND UNIVERSITE LIBRE DE BRUXELLES HAS NO OBLIGATIONS TO
 * PROVIDE MAINTENANCE, SUPPORT, UPDATES, ENHANCEMENTS, OR MODIFICATIONS.
 *
 *****************************************************************************/

/* AUTO-GENERATED - DO NOT EDIT. Run: npm run generate */

#include <stdlib.h>
#include <string.h>
/*
 * <meos.h> stands in for <postgres.h> here, and including both breaks it.
 *
 * The installed <meos.h> is assembled rather than copied from the source tree:
 * MEOS splices its PostgreSQL-compat definitions into it under `#ifndef
 * POSTGRES_H`, which supplies Datum, DateADT, TimestampTz, Interval and the
 * de-prefixed base I/O (interval_in, date_in, timestamptz_in, …) that carry no
 * meos_ prefix precisely so they do not collide with a real PostgreSQL. Pulling
 * in the vendored <postgres.h> first defines POSTGRES_H, the spliced block is
 * skipped, and those types and declarations vanish.
 *
 * So the module compiles against the installed umbrella alone. Only the Datum
 * accessors are missing from it, and they are defined below beside the
 * Int64GetDatum/Float8GetDatum this file already supplies for the same reason.
 */
#include <meos.h>
#include <meos_cbuffer.h>
#include <meos_cellindex.h>
#include <meos_geo.h>
#include <meos_h3.h>
#include <meos_json.h>
#include <meos_npoint.h>
#include <meos_pointcloud.h>
#include <meos_pose.h>
#include <meos_quadbin.h>
#include <meos_raster.h>
#include <meos_rgeo.h>
#include <meos_s2cell.h>
#include <pg_bool.h>
#include <pg_date.h>
#include <pg_float.h>
#include <pg_int.h>
#include <pg_interval.h>
#include <pg_text.h>
#include <pg_time.h>
#include <pg_timestamp.h>
#include <emscripten.h>

/*
 * The Datum accessors PostgreSQL declares in postgres.h.
 *
 * Whether a 64-bit value rides inside a Datum or behind a pointer is decided by
 * the pointer width: PostgreSQL sets USE_FLOAT8_BYVAL when SIZEOF_VOID_P >= 8,
 * and Datum is uintptr_t. This module builds with -sMEMORY64=1, so pointers are
 * 8 bytes and a TimestampTz or an int64 span bound rides inside the Datum
 * itself. Reading such a Datum through a pointer returns whatever the value
 * happens to address, which is how a bigint span reports a neighbour it does
 * not touch as adjacent.
 *
 * The condition below reproduces PostgreSQL's, so both widths stay correct.
 */
#include <stdint.h>

typedef double float8;

#if UINTPTR_MAX > 0xFFFFFFFFu
#define USE_FLOAT8_BYVAL 1
#endif

#ifndef PointerGetDatum
#define PointerGetDatum(X)  ((Datum) (X))
#endif

#ifdef USE_FLOAT8_BYVAL

#define DatumGetInt64(X)  ((int64) (X))
#define Int64GetDatum(X)  ((Datum) (X))

static inline Datum Float8GetDatum(float8 X) {
    union { float8 value; int64 retval; } myunion;
    myunion.value = X;
    return (Datum) myunion.retval;
}

#else

#define DatumGetInt64(X)  (*((int64 *) DatumGetPointer(X)))

static inline Datum Int64GetDatum(int64 X) {
    int64 *ptr = (int64 *) malloc(sizeof(int64));
    *ptr = X;
    return PointerGetDatum(ptr);
}

static inline Datum Float8GetDatum(float8 X) {
    float8 *ptr = (float8 *) malloc(sizeof(float8));
    *ptr = X;
    return PointerGetDatum(ptr);
}

#endif

#define DatumGetTimestampTz(X)  ((TimestampTz) DatumGetInt64(X))
#define TimestampTzGetDatum(X)  Int64GetDatum(X)

/* --- Error handler --- */
/*
 * A static C error handler stores the last errlevel/errcode/errmsg produced
 * by any MEOS call.  JS reads these globals via meos_err_* accessors after
 * every generated wrapper call and throws a MeosError if errcode != 0.
 * This mirrors the MeosErrorHandler.checkError() pattern in JMEOS.
 */
static int  _meos_last_errcode  = 0;
static int  _meos_last_errlevel = 0;
static char _meos_last_errmsg[512] = {0};

static void _meos_error_handler(int errlevel, int errcode, const char *errmsg) {
    _meos_last_errcode  = errcode;
    _meos_last_errlevel = errlevel;
    if (errmsg)
        strncpy(_meos_last_errmsg, errmsg, sizeof(_meos_last_errmsg) - 1);
    else
        _meos_last_errmsg[0] = '\0';
}

EMSCRIPTEN_KEEPALIVE int         meos_err_code()  { return _meos_last_errcode; }
EMSCRIPTEN_KEEPALIVE int         meos_err_level() { return _meos_last_errlevel; }
EMSCRIPTEN_KEEPALIVE const char *meos_err_msg()   { return _meos_last_errmsg; }
EMSCRIPTEN_KEEPALIVE void        meos_err_clear() {
    _meos_last_errcode  = 0;
    _meos_last_errlevel = 0;
    _meos_last_errmsg[0] = '\0';
}

/* --- Init --- */
EMSCRIPTEN_KEEPALIVE
void meos_init_lib() {
    meos_initialize();
    meos_initialize_timezone("UTC");
    meos_initialize_error_handler(_meos_error_handler);
}

EMSCRIPTEN_KEEPALIVE
const char *meos_ping() { return "pong"; }

/* --- Memory helpers --- */
EMSCRIPTEN_KEEPALIVE
int meos_pointer_size() { return (int) sizeof(void *); }

/* --- A text of an array ---
 * An element of an array of `text *` crosses as a string, as a `text *` a
 * wrapper takes or answers alone does (cstring_to_text, text_to_cstring). */
EMSCRIPTEN_KEEPALIVE
text *meos_text_from_cstring(const char *str) { return cstring_to_text(str); }

EMSCRIPTEN_KEEPALIVE
char *meos_text_to_cstring(const text *txt) { return text_to_cstring(txt); }

/* --- Generated wrappers --- */
/* === meos.h === */

EMSCRIPTEN_KEEPALIVE
int bool_in_w(const char * str) {
  return (int) bool_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * bool_out_w(int b, size_t * size_out) {
  return bool_out((bool) b, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * float8_out_w(double num, int maxdd, size_t * size_out) {
  return float8_out(num, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
DateADT date_in_w(const char * str) {
  return date_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * date_out_w(DateADT date, size_t * size_out) {
  return date_out(date, size_out);
}

EMSCRIPTEN_KEEPALIVE
int interval_cmp_w(const Interval * interv1, const Interval * interv2) {
  return interval_cmp(interv1, interv2);
}

EMSCRIPTEN_KEEPALIVE
Interval * interval_in_w(const char * str, int32 typmod) {
  return interval_in(str, typmod);
}

EMSCRIPTEN_KEEPALIVE
char * interval_out_w(const Interval * interv, size_t * size_out) {
  return interval_out(interv, size_out);
}

EMSCRIPTEN_KEEPALIVE
TimeADT time_in_w(const char * str, int32 typmod) {
  return time_in(str, typmod);
}

EMSCRIPTEN_KEEPALIVE
char * time_out_w(TimeADT time, size_t * size_out) {
  return time_out(time, size_out);
}

EMSCRIPTEN_KEEPALIVE
long long timestamp_in_w(const char * str, int32 typmod) {
  return timestamp_in(str, typmod);
}

EMSCRIPTEN_KEEPALIVE
char * timestamp_out_w(long long ts, size_t * size_out) {
  return timestamp_out((Timestamp) ts, size_out);
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_in_w(const char * str, int32 typmod) {
  return timestamptz_in(str, typmod);
}

EMSCRIPTEN_KEEPALIVE
char * timestamptz_out_w(long long tstz, size_t * size_out) {
  return timestamptz_out((TimestampTz) tstz, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * cstring_to_text_w(const char * str) {
  text *_t = cstring_to_text(str);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * text_in_w(const char * str) {
  text *_t = text_in(str);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * text_out_w(const char * txt, size_t * size_out) {
  text *_txt_txt = cstring_to_text(txt);
  char * _r = text_out(_txt_txt, size_out);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int text_cmp_w(const char * txt1, const char * txt2, Oid collid) {
  text *_txt_txt1 = cstring_to_text(txt1);
  text *_txt_txt2 = cstring_to_text(txt2);
  int _r = text_cmp(_txt_txt1, _txt_txt2, collid);
  free(_txt_txt1);
  free(_txt_txt2);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
char * text_initcap_w(const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  text *_t = text_initcap(_txt_txt);
  free(_txt_txt);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * text_lower_w(const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  text *_t = text_lower(_txt_txt);
  free(_txt_txt);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * text_upper_w(const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  text *_t = text_upper(_txt_txt);
  free(_txt_txt);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * textcat_text_text_w(const char * txt1, const char * txt2) {
  text *_txt_txt1 = cstring_to_text(txt1);
  text *_txt_txt2 = cstring_to_text(txt2);
  text *_t = textcat_text_text(_txt_txt1, _txt_txt2);
  free(_txt_txt1);
  free(_txt_txt2);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
void meos_initialize_allocator_w(meos_malloc_fn malloc_fn, meos_realloc_fn realloc_fn, meos_free_fn free_fn) {
  meos_initialize_allocator(malloc_fn, realloc_fn, free_fn);
}

EMSCRIPTEN_KEEPALIVE
MeosArray * meos_array_create_w(int elem_size) {
  return meos_array_create(elem_size);
}

EMSCRIPTEN_KEEPALIVE
void meos_array_add_w(MeosArray * array, void * value) {
  meos_array_add(array, value);
}

EMSCRIPTEN_KEEPALIVE
void * meos_array_get_w(const MeosArray * array, int n) {
  return meos_array_get(array, n);
}

EMSCRIPTEN_KEEPALIVE
int meos_array_count_w(const MeosArray * array) {
  return meos_array_count(array);
}

EMSCRIPTEN_KEEPALIVE
void meos_array_reset_w(MeosArray * array) {
  meos_array_reset(array);
}

EMSCRIPTEN_KEEPALIVE
void meos_array_reset_free_w(MeosArray * array) {
  meos_array_reset_free(array);
}

EMSCRIPTEN_KEEPALIVE
void meos_array_destroy_w(MeosArray * array) {
  meos_array_destroy(array);
}

EMSCRIPTEN_KEEPALIVE
void meos_array_destroy_free_w(MeosArray * array) {
  meos_array_destroy_free(array);
}

EMSCRIPTEN_KEEPALIVE
int meos_errno_w() {
  return meos_errno();
}

EMSCRIPTEN_KEEPALIVE
int meos_errno_set_w(int err) {
  return meos_errno_set(err);
}

EMSCRIPTEN_KEEPALIVE
int meos_errno_restore_w(int err) {
  return meos_errno_restore(err);
}

EMSCRIPTEN_KEEPALIVE
int meos_errno_reset_w() {
  return meos_errno_reset();
}

EMSCRIPTEN_KEEPALIVE
void meos_initialize_noexit_error_handler_w() {
  meos_initialize_noexit_error_handler();
}

EMSCRIPTEN_KEEPALIVE
void meos_initialize_interrupt_handler_w(interrupt_handler_fn handler) {
  meos_initialize_interrupt_handler(handler);
}

EMSCRIPTEN_KEEPALIVE
const char * indexsearchop_name_w(IndexSearchOp op) {
  return indexsearchop_name(op);
}

EMSCRIPTEN_KEEPALIVE
IndexSearchOp indexsearchop_from_string_w(const char * str) {
  return indexsearchop_from_string(str);
}

EMSCRIPTEN_KEEPALIVE
MeosArray * index_result_create_w() {
  return index_result_create();
}

EMSCRIPTEN_KEEPALIVE
int index_result_id_w(const MeosArray * result, int n, int64 * id) {
  return (int) index_result_id(result, n, id);
}

EMSCRIPTEN_KEEPALIVE
RTree * rtree_create_intspan_w() {
  return rtree_create_intspan();
}

EMSCRIPTEN_KEEPALIVE
RTree * rtree_create_bigintspan_w() {
  return rtree_create_bigintspan();
}

EMSCRIPTEN_KEEPALIVE
RTree * rtree_create_floatspan_w() {
  return rtree_create_floatspan();
}

EMSCRIPTEN_KEEPALIVE
RTree * rtree_create_datespan_w() {
  return rtree_create_datespan();
}

EMSCRIPTEN_KEEPALIVE
RTree * rtree_create_tstzspan_w() {
  return rtree_create_tstzspan();
}

EMSCRIPTEN_KEEPALIVE
RTree * rtree_create_tbox_w() {
  return rtree_create_tbox();
}

EMSCRIPTEN_KEEPALIVE
RTree * rtree_create_stbox_w() {
  return rtree_create_stbox();
}

EMSCRIPTEN_KEEPALIVE
void rtree_free_w(RTree * rtree) {
  rtree_free(rtree);
}

EMSCRIPTEN_KEEPALIVE
int rtree_num_entries_w(const RTree * rtree) {
  return rtree_num_entries(rtree);
}

EMSCRIPTEN_KEEPALIVE
int64 rtree_mem_size_w(const RTree * rtree) {
  return rtree_mem_size(rtree);
}

EMSCRIPTEN_KEEPALIVE
int rtree_height_w(const RTree * rtree) {
  return rtree_height(rtree);
}

EMSCRIPTEN_KEEPALIVE
int rtree_insert_temporal_w(RTree * rtree, const Temporal * temp, int64 id) {
  return (int) rtree_insert_temporal(rtree, temp, id);
}

EMSCRIPTEN_KEEPALIVE
int rtree_insert_temporal_split_w(RTree * rtree, const Temporal * temp, int64 id, int maxboxes) {
  return (int) rtree_insert_temporal_split(rtree, temp, id, maxboxes);
}

EMSCRIPTEN_KEEPALIVE
int rtree_join_w(const RTree * rtree1, const RTree * rtree2, IndexSearchOp op, MeosArray * result) {
  return rtree_join(rtree1, rtree2, op, result);
}

EMSCRIPTEN_KEEPALIVE
int rtree_search_temporal_w(const RTree * rtree, IndexSearchOp op, const Temporal * temp, MeosArray * result) {
  return rtree_search_temporal(rtree, op, temp, result);
}

EMSCRIPTEN_KEEPALIVE
int rtree_search_temporal_dedup_w(const RTree * rtree, IndexSearchOp op, const Temporal * temp, int maxboxes, MeosArray * result) {
  return rtree_search_temporal_dedup(rtree, op, temp, maxboxes, result);
}

EMSCRIPTEN_KEEPALIVE
int rtree_nn_cursor_next_w(RTreeNNCursor * cursor, int64 * id_out, double * dist_out) {
  return (int) rtree_nn_cursor_next(cursor, id_out, dist_out);
}

EMSCRIPTEN_KEEPALIVE
void rtree_nn_cursor_close_w(RTreeNNCursor * cursor) {
  rtree_nn_cursor_close(cursor);
}

EMSCRIPTEN_KEEPALIVE
int rtree_insert_span_w(RTree * rtree, const Span * bbox, int64 id) {
  return (int) rtree_insert_span(rtree, bbox, id);
}

EMSCRIPTEN_KEEPALIVE
int rtree_load_span_w(RTree * rtree, const Span * boxes, const int64 * ids, int count) {
  return (int) rtree_load_span(rtree, boxes, ids, count);
}

EMSCRIPTEN_KEEPALIVE
int rtree_search_span_w(const RTree * rtree, IndexSearchOp op, const Span * query, MeosArray * result) {
  return rtree_search_span(rtree, op, query, result);
}

EMSCRIPTEN_KEEPALIVE
RTreeNNCursor * rtree_nn_cursor_open_span_w(const RTree * rtree, const Span * query) {
  return rtree_nn_cursor_open_span(rtree, query);
}

EMSCRIPTEN_KEEPALIVE
int rtree_insert_tbox_w(RTree * rtree, const TBox * bbox, int64 id) {
  return (int) rtree_insert_tbox(rtree, bbox, id);
}

EMSCRIPTEN_KEEPALIVE
int rtree_load_tbox_w(RTree * rtree, const TBox * boxes, const int64 * ids, int count) {
  return (int) rtree_load_tbox(rtree, boxes, ids, count);
}

EMSCRIPTEN_KEEPALIVE
int rtree_search_tbox_w(const RTree * rtree, IndexSearchOp op, const TBox * query, MeosArray * result) {
  return rtree_search_tbox(rtree, op, query, result);
}

EMSCRIPTEN_KEEPALIVE
RTreeNNCursor * rtree_nn_cursor_open_tbox_w(const RTree * rtree, const TBox * query) {
  return rtree_nn_cursor_open_tbox(rtree, query);
}

EMSCRIPTEN_KEEPALIVE
int rtree_insert_stbox_w(RTree * rtree, const STBox * bbox, int64 id) {
  return (int) rtree_insert_stbox(rtree, bbox, id);
}

EMSCRIPTEN_KEEPALIVE
int rtree_load_stbox_w(RTree * rtree, const STBox * boxes, const int64 * ids, int count) {
  return (int) rtree_load_stbox(rtree, boxes, ids, count);
}

EMSCRIPTEN_KEEPALIVE
int rtree_search_stbox_w(const RTree * rtree, IndexSearchOp op, const STBox * query, MeosArray * result) {
  return rtree_search_stbox(rtree, op, query, result);
}

EMSCRIPTEN_KEEPALIVE
RTreeNNCursor * rtree_nn_cursor_open_stbox_w(const RTree * rtree, const STBox * query) {
  return rtree_nn_cursor_open_stbox(rtree, query);
}

EMSCRIPTEN_KEEPALIVE
const char * sptreekind_name_w(SPTreeKind kind) {
  return sptreekind_name(kind);
}

EMSCRIPTEN_KEEPALIVE
SPTreeKind sptreekind_from_string_w(const char * str) {
  return sptreekind_from_string(str);
}

EMSCRIPTEN_KEEPALIVE
SPTree * sptree_create_intspan_w(SPTreeKind kind) {
  return sptree_create_intspan(kind);
}

EMSCRIPTEN_KEEPALIVE
SPTree * sptree_create_bigintspan_w(SPTreeKind kind) {
  return sptree_create_bigintspan(kind);
}

EMSCRIPTEN_KEEPALIVE
SPTree * sptree_create_floatspan_w(SPTreeKind kind) {
  return sptree_create_floatspan(kind);
}

EMSCRIPTEN_KEEPALIVE
SPTree * sptree_create_datespan_w(SPTreeKind kind) {
  return sptree_create_datespan(kind);
}

EMSCRIPTEN_KEEPALIVE
SPTree * sptree_create_tstzspan_w(SPTreeKind kind) {
  return sptree_create_tstzspan(kind);
}

EMSCRIPTEN_KEEPALIVE
SPTree * sptree_create_tbox_w(SPTreeKind kind) {
  return sptree_create_tbox(kind);
}

EMSCRIPTEN_KEEPALIVE
SPTree * sptree_create_stbox_w(SPTreeKind kind) {
  return sptree_create_stbox(kind);
}

EMSCRIPTEN_KEEPALIVE
void sptree_free_w(SPTree * sptree) {
  sptree_free(sptree);
}

EMSCRIPTEN_KEEPALIVE
int sptree_num_entries_w(const SPTree * sptree) {
  return sptree_num_entries(sptree);
}

EMSCRIPTEN_KEEPALIVE
int64 sptree_mem_size_w(const SPTree * sptree) {
  return sptree_mem_size(sptree);
}

EMSCRIPTEN_KEEPALIVE
int sptree_height_w(const SPTree * sptree) {
  return sptree_height(sptree);
}

EMSCRIPTEN_KEEPALIVE
int sptree_insert_temporal_w(SPTree * sptree, const Temporal * temp, int64 id) {
  return (int) sptree_insert_temporal(sptree, temp, id);
}

EMSCRIPTEN_KEEPALIVE
int sptree_insert_temporal_split_w(SPTree * sptree, const Temporal * temp, int64 id, int maxboxes) {
  return (int) sptree_insert_temporal_split(sptree, temp, id, maxboxes);
}

EMSCRIPTEN_KEEPALIVE
int sptree_join_w(const SPTree * sptree1, const SPTree * sptree2, IndexSearchOp op, MeosArray * result) {
  return sptree_join(sptree1, sptree2, op, result);
}

EMSCRIPTEN_KEEPALIVE
int sptree_search_temporal_w(const SPTree * sptree, IndexSearchOp op, const Temporal * temp, MeosArray * result) {
  return sptree_search_temporal(sptree, op, temp, result);
}

EMSCRIPTEN_KEEPALIVE
int sptree_search_temporal_dedup_w(const SPTree * sptree, IndexSearchOp op, const Temporal * temp, int maxboxes, MeosArray * result) {
  return sptree_search_temporal_dedup(sptree, op, temp, maxboxes, result);
}

EMSCRIPTEN_KEEPALIVE
int sptree_nn_cursor_next_w(SPNNCursor * cursor, int64 * id_out, double * dist_out) {
  return (int) sptree_nn_cursor_next(cursor, id_out, dist_out);
}

EMSCRIPTEN_KEEPALIVE
void sptree_nn_cursor_close_w(SPNNCursor * cursor) {
  sptree_nn_cursor_close(cursor);
}

EMSCRIPTEN_KEEPALIVE
int sptree_insert_span_w(SPTree * sptree, const Span * bbox, int64 id) {
  return (int) sptree_insert_span(sptree, bbox, id);
}

EMSCRIPTEN_KEEPALIVE
int sptree_load_span_w(SPTree * sptree, const Span * boxes, const int64 * ids, int count) {
  return (int) sptree_load_span(sptree, boxes, ids, count);
}

EMSCRIPTEN_KEEPALIVE
int sptree_search_span_w(const SPTree * sptree, IndexSearchOp op, const Span * query, MeosArray * result) {
  return sptree_search_span(sptree, op, query, result);
}

EMSCRIPTEN_KEEPALIVE
SPNNCursor * sptree_nn_cursor_open_span_w(const SPTree * sptree, const Span * query) {
  return sptree_nn_cursor_open_span(sptree, query);
}

EMSCRIPTEN_KEEPALIVE
int sptree_insert_tbox_w(SPTree * sptree, const TBox * bbox, int64 id) {
  return (int) sptree_insert_tbox(sptree, bbox, id);
}

EMSCRIPTEN_KEEPALIVE
int sptree_load_tbox_w(SPTree * sptree, const TBox * boxes, const int64 * ids, int count) {
  return (int) sptree_load_tbox(sptree, boxes, ids, count);
}

EMSCRIPTEN_KEEPALIVE
int sptree_search_tbox_w(const SPTree * sptree, IndexSearchOp op, const TBox * query, MeosArray * result) {
  return sptree_search_tbox(sptree, op, query, result);
}

EMSCRIPTEN_KEEPALIVE
SPNNCursor * sptree_nn_cursor_open_tbox_w(const SPTree * sptree, const TBox * query) {
  return sptree_nn_cursor_open_tbox(sptree, query);
}

EMSCRIPTEN_KEEPALIVE
int sptree_insert_stbox_w(SPTree * sptree, const STBox * bbox, int64 id) {
  return (int) sptree_insert_stbox(sptree, bbox, id);
}

EMSCRIPTEN_KEEPALIVE
int sptree_load_stbox_w(SPTree * sptree, const STBox * boxes, const int64 * ids, int count) {
  return (int) sptree_load_stbox(sptree, boxes, ids, count);
}

EMSCRIPTEN_KEEPALIVE
int sptree_search_stbox_w(const SPTree * sptree, IndexSearchOp op, const STBox * query, MeosArray * result) {
  return sptree_search_stbox(sptree, op, query, result);
}

EMSCRIPTEN_KEEPALIVE
SPNNCursor * sptree_nn_cursor_open_stbox_w(const SPTree * sptree, const STBox * query) {
  return sptree_nn_cursor_open_stbox(sptree, query);
}

EMSCRIPTEN_KEEPALIVE
void meos_initialize_collation_w() {
  meos_initialize_collation();
}

EMSCRIPTEN_KEEPALIVE
void meos_finalize_collation_w() {
  meos_finalize_collation();
}

EMSCRIPTEN_KEEPALIVE
void meos_finalize_relate_w() {
  meos_finalize_relate();
}

EMSCRIPTEN_KEEPALIVE
int meos_set_datestyle_w(const char * newval, void * extra) {
  return (int) meos_set_datestyle(newval, extra);
}

EMSCRIPTEN_KEEPALIVE
int meos_set_intervalstyle_w(const char * newval, int extra) {
  return (int) meos_set_intervalstyle(newval, extra);
}

EMSCRIPTEN_KEEPALIVE
char * meos_get_datestyle_w(size_t * size_out) {
  return meos_get_datestyle(size_out);
}

EMSCRIPTEN_KEEPALIVE
char * meos_get_intervalstyle_w(size_t * size_out) {
  return meos_get_intervalstyle(size_out);
}

EMSCRIPTEN_KEEPALIVE
void meos_set_spatial_ref_sys_csv_w(const char * path) {
  meos_set_spatial_ref_sys_csv(path);
}

EMSCRIPTEN_KEEPALIVE
void meos_set_ways_csv_w(const char * path) {
  meos_set_ways_csv(path);
}

EMSCRIPTEN_KEEPALIVE
char * meos_version_w(size_t * size_out) {
  return meos_version(size_out);
}

EMSCRIPTEN_KEEPALIVE
char * meos_full_version_w(size_t * size_out) {
  return meos_full_version(size_out);
}

EMSCRIPTEN_KEEPALIVE
Set * bigintset_in_w(const char * str) {
  return bigintset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Span * bigintspan_expand_w(const Span * s, int64 value) {
  return bigintspan_expand(s, value);
}

EMSCRIPTEN_KEEPALIVE
Span * bigintspan_in_w(const char * str) {
  return bigintspan_in(str);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * bigintspanset_in_w(const char * str) {
  return bigintspanset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * dateset_in_w(const char * str) {
  return dateset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Span * datespan_in_w(const char * str) {
  return datespan_in(str);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * datespanset_in_w(const char * str) {
  return datespanset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * floatset_in_w(const char * str) {
  return floatset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_expand_w(const Span * s, double value) {
  return floatspan_expand(s, value);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_in_w(const char * str) {
  return floatspan_in(str);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * floatspanset_in_w(const char * str) {
  return floatspanset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * intset_in_w(const char * str) {
  return intset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Span * intspan_expand_w(const Span * s, int32 value) {
  return intspan_expand(s, value);
}

EMSCRIPTEN_KEEPALIVE
Span * intspan_in_w(const char * str) {
  return intspan_in(str);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intspanset_in_w(const char * str) {
  return intspanset_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * set_as_hexwkb_w(const Set * s, uint8 variant, size_t * size_out) {
  return set_as_hexwkb(s, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * set_as_wkb_w(const Set * s, uint8 variant, size_t * size_out) {
  return set_as_wkb(s, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
Set * set_from_hexwkb_w(const char * hexwkb) {
  return set_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
Set * set_from_wkb_w(const uint8 * wkb, size_t size) {
  return set_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
char * set_out_w(const Set * s, int maxdd, size_t * size_out) {
  return set_out(s, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * span_as_hexwkb_w(const Span * s, uint8 variant, size_t * size_out) {
  return span_as_hexwkb(s, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * span_as_wkb_w(const Span * s, uint8 variant, size_t * size_out) {
  return span_as_wkb(s, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
Span * span_from_hexwkb_w(const char * hexwkb) {
  return span_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
Span * span_from_wkb_w(const uint8 * wkb, size_t size) {
  return span_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
char * span_out_w(const Span * s, int maxdd, size_t * size_out) {
  return span_out(s, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * spanset_as_hexwkb_w(const SpanSet * ss, uint8 variant, size_t * size_out) {
  return spanset_as_hexwkb(ss, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * spanset_as_wkb_w(const SpanSet * ss, uint8 variant, size_t * size_out) {
  return spanset_as_wkb(ss, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * spanset_from_hexwkb_w(const char * hexwkb) {
  return spanset_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * spanset_from_wkb_w(const uint8 * wkb, size_t size) {
  return spanset_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
char * spanset_out_w(const SpanSet * ss, int maxdd, size_t * size_out) {
  return spanset_out(ss, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
Set * textset_in_w(const char * str) {
  return textset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * tstzset_in_w(const char * str) {
  return tstzset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Span * tstzspan_in_w(const char * str) {
  return tstzspan_in(str);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * tstzspanset_in_w(const char * str) {
  return tstzspanset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * bigintset_make_w(const int64 * values, int count) {
  return bigintset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Span * bigintspan_make_w(int64 lower, int64 upper, int lower_inc, int upper_inc) {
  return bigintspan_make(lower, upper, (bool) lower_inc, (bool) upper_inc);
}

EMSCRIPTEN_KEEPALIVE
Set * dateset_make_w(const DateADT * values, int count) {
  return dateset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Span * datespan_make_w(DateADT lower, DateADT upper, int lower_inc, int upper_inc) {
  return datespan_make(lower, upper, (bool) lower_inc, (bool) upper_inc);
}

EMSCRIPTEN_KEEPALIVE
Set * floatset_make_w(const double * values, int count) {
  return floatset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_make_w(double lower, double upper, int lower_inc, int upper_inc) {
  return floatspan_make(lower, upper, (bool) lower_inc, (bool) upper_inc);
}

EMSCRIPTEN_KEEPALIVE
Set * intset_make_w(const int32 * values, int count) {
  return intset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Span * intspan_make_w(int32 lower, int32 upper, int lower_inc, int upper_inc) {
  return intspan_make(lower, upper, (bool) lower_inc, (bool) upper_inc);
}

EMSCRIPTEN_KEEPALIVE
Set * set_copy_w(const Set * s) {
  return set_copy(s);
}

EMSCRIPTEN_KEEPALIVE
Span * span_copy_w(const Span * s) {
  return span_copy(s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * spanset_copy_w(const SpanSet * ss) {
  return spanset_copy(ss);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * spanset_make_w(Span * spans, int count) {
  return spanset_make(spans, count);
}

EMSCRIPTEN_KEEPALIVE
Set * textset_make_w(text ** values, int count) {
  return textset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Set * tstzset_make_w(const TimestampTz * values, int count) {
  return tstzset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Span * tstzspan_make_w(long long lower, long long upper, int lower_inc, int upper_inc) {
  return tstzspan_make((TimestampTz) lower, (TimestampTz) upper, (bool) lower_inc, (bool) upper_inc);
}

EMSCRIPTEN_KEEPALIVE
Set * bigint_to_set_w(int64 i) {
  return bigint_to_set(i);
}

EMSCRIPTEN_KEEPALIVE
Span * bigint_to_span_w(int64 i) {
  return bigint_to_span(i);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * bigint_to_spanset_w(int64 i) {
  return bigint_to_spanset(i);
}

EMSCRIPTEN_KEEPALIVE
Set * date_to_set_w(DateADT d) {
  return date_to_set(d);
}

EMSCRIPTEN_KEEPALIVE
Span * date_to_span_w(DateADT d) {
  return date_to_span(d);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * date_to_spanset_w(DateADT d) {
  return date_to_spanset(d);
}

EMSCRIPTEN_KEEPALIVE
int32 date_to_unix_days_w(DateADT d) {
  return date_to_unix_days(d);
}

EMSCRIPTEN_KEEPALIVE
Set * dateset_origins_w(const Set * s, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  Set * _r = dateset_origins(s, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * dateset_origins_interval_w(const Set * s, const char * zone, const Interval * local) {
  text *_txt_zone = cstring_to_text(zone);
  Set * _r = dateset_origins_interval(s, _txt_zone, local);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * dateset_to_tstzset_w(const Set * s) {
  return dateset_to_tstzset(s);
}

EMSCRIPTEN_KEEPALIVE
Span * datespan_to_tstzspan_w(const Span * s) {
  return datespan_to_tstzspan(s);
}

EMSCRIPTEN_KEEPALIVE
Set * datespan_weekdays_w(const Span * s, int weekdays) {
  return datespan_weekdays(s, weekdays);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * datespanset_to_tstzspanset_w(const SpanSet * ss) {
  return datespanset_to_tstzspanset(ss);
}

EMSCRIPTEN_KEEPALIVE
Set * float_to_set_w(double d) {
  return float_to_set(d);
}

EMSCRIPTEN_KEEPALIVE
Span * float_to_span_w(double d) {
  return float_to_span(d);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * float_to_spanset_w(double d) {
  return float_to_spanset(d);
}

EMSCRIPTEN_KEEPALIVE
Set * floatset_to_intset_w(const Set * s) {
  return floatset_to_intset(s);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_to_intspan_w(const Span * s) {
  return floatspan_to_intspan(s);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_to_bigintspan_w(const Span * s) {
  return floatspan_to_bigintspan(s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * floatspanset_to_intspanset_w(const SpanSet * ss) {
  return floatspanset_to_intspanset(ss);
}

EMSCRIPTEN_KEEPALIVE
Set * int_to_set_w(int32 i) {
  return int_to_set(i);
}

EMSCRIPTEN_KEEPALIVE
Span * int_to_span_w(int32 i) {
  return int_to_span(i);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * int_to_spanset_w(int32 i) {
  return int_to_spanset(i);
}

EMSCRIPTEN_KEEPALIVE
Set * intset_to_floatset_w(const Set * s) {
  return intset_to_floatset(s);
}

EMSCRIPTEN_KEEPALIVE
Span * intspan_to_floatspan_w(const Span * s) {
  return intspan_to_floatspan(s);
}

EMSCRIPTEN_KEEPALIVE
Span * intspan_to_bigintspan_w(const Span * s) {
  return intspan_to_bigintspan(s);
}

EMSCRIPTEN_KEEPALIVE
Span * bigintspan_to_intspan_w(const Span * s) {
  return bigintspan_to_intspan(s);
}

EMSCRIPTEN_KEEPALIVE
Span * bigintspan_to_floatspan_w(const Span * s) {
  return bigintspan_to_floatspan(s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intspanset_to_floatspanset_w(const SpanSet * ss) {
  return intspanset_to_floatspanset(ss);
}

EMSCRIPTEN_KEEPALIVE
Interval * interval_from_parts_w(int32 months, int32 days, int64 us) {
  return interval_from_parts(months, days, us);
}

EMSCRIPTEN_KEEPALIVE
int interval_to_parts_w(const Interval * interv, int32 * months, int32 * days, int64 * us) {
  return (int) interval_to_parts(interv, months, days, us);
}

EMSCRIPTEN_KEEPALIVE
Span * set_to_span_w(const Set * s) {
  return set_to_span(s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * set_to_spanset_w(const Set * s) {
  return set_to_spanset(s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * span_to_spanset_w(const Span * s) {
  return span_to_spanset(s);
}

EMSCRIPTEN_KEEPALIVE
Set * text_to_set_w(const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Set * _r = text_to_set(_txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int64 timestamp_to_unix_us_w(long long ts) {
  return timestamp_to_unix_us((Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
Set * timestamptz_to_set_w(long long t) {
  return timestamptz_to_set((TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Span * timestamptz_to_span_w(long long t) {
  return timestamptz_to_span((TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * timestamptz_to_spanset_w(long long t) {
  return timestamptz_to_spanset((TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int64 timestamptz_to_unix_ms_w(long long t) {
  return timestamptz_to_unix_ms((TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int64 timestamptz_to_unix_us_w(long long t) {
  return timestamptz_to_unix_us((TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Set * tstzset_to_dateset_w(const Set * s) {
  return tstzset_to_dateset(s);
}

EMSCRIPTEN_KEEPALIVE
Span * tstzspan_to_datespan_w(const Span * s) {
  return tstzspan_to_datespan(s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * tstzspanset_to_datespanset_w(const SpanSet * ss) {
  return tstzspanset_to_datespanset(ss);
}

EMSCRIPTEN_KEEPALIVE
DateADT unix_days_to_date_w(int32 days) {
  return unix_days_to_date(days);
}

EMSCRIPTEN_KEEPALIVE
long long unix_ms_to_timestamptz_w(int64 ms) {
  return unix_ms_to_timestamptz(ms);
}

EMSCRIPTEN_KEEPALIVE
long long unix_us_to_timestamp_w(int64 us) {
  return unix_us_to_timestamp(us);
}

EMSCRIPTEN_KEEPALIVE
long long unix_us_to_timestamptz_w(int64 us) {
  return unix_us_to_timestamptz(us);
}

EMSCRIPTEN_KEEPALIVE
int64 bigintset_end_value_w(const Set * s) {
  return bigintset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
int64 bigintset_start_value_w(const Set * s) {
  return bigintset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int bigintset_value_n_w(const Set * s, int n, long long *_out) {
  int64 r;
  if (!bigintset_value_n(s, n, &r)) return 0;
  *_out = (long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int64 * bigintset_values_w(const Set * s, int * count) {
  return bigintset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
int64 bigintspan_lower_w(const Span * s) {
  return bigintspan_lower(s);
}

EMSCRIPTEN_KEEPALIVE
int64 bigintspan_upper_w(const Span * s) {
  return bigintspan_upper(s);
}

EMSCRIPTEN_KEEPALIVE
int64 bigintspan_width_w(const Span * s) {
  return bigintspan_width(s);
}

EMSCRIPTEN_KEEPALIVE
int64 bigintspanset_lower_w(const SpanSet * ss) {
  return bigintspanset_lower(ss);
}

EMSCRIPTEN_KEEPALIVE
int64 bigintspanset_upper_w(const SpanSet * ss) {
  return bigintspanset_upper(ss);
}

EMSCRIPTEN_KEEPALIVE
int64 bigintspanset_width_w(const SpanSet * ss, int boundspan) {
  return bigintspanset_width(ss, (bool) boundspan);
}

EMSCRIPTEN_KEEPALIVE
DateADT dateset_end_value_w(const Set * s) {
  return dateset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
DateADT dateset_start_value_w(const Set * s) {
  return dateset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int dateset_value_n_w(const Set * s, int n, int *_out) {
  DateADT r;
  if (!dateset_value_n(s, n, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
DateADT * dateset_values_w(const Set * s, int * count) {
  return dateset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
Interval * datespan_duration_w(const Span * s) {
  return datespan_duration(s);
}

EMSCRIPTEN_KEEPALIVE
DateADT datespan_lower_w(const Span * s) {
  return datespan_lower(s);
}

EMSCRIPTEN_KEEPALIVE
DateADT datespan_upper_w(const Span * s) {
  return datespan_upper(s);
}

EMSCRIPTEN_KEEPALIVE
int datespanset_date_n_w(const SpanSet * ss, int n, int *_out) {
  DateADT r;
  if (!datespanset_date_n(ss, n, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Set * datespanset_dates_w(const SpanSet * ss) {
  return datespanset_dates(ss);
}

EMSCRIPTEN_KEEPALIVE
Interval * datespanset_duration_w(const SpanSet * ss, int boundspan) {
  return datespanset_duration(ss, (bool) boundspan);
}

EMSCRIPTEN_KEEPALIVE
DateADT datespanset_end_date_w(const SpanSet * ss) {
  return datespanset_end_date(ss);
}

EMSCRIPTEN_KEEPALIVE
DateADT datespanset_lower_w(const SpanSet * ss) {
  return datespanset_lower(ss);
}

EMSCRIPTEN_KEEPALIVE
int datespanset_num_dates_w(const SpanSet * ss) {
  return datespanset_num_dates(ss);
}

EMSCRIPTEN_KEEPALIVE
DateADT datespanset_start_date_w(const SpanSet * ss) {
  return datespanset_start_date(ss);
}

EMSCRIPTEN_KEEPALIVE
DateADT datespanset_upper_w(const SpanSet * ss) {
  return datespanset_upper(ss);
}

EMSCRIPTEN_KEEPALIVE
double floatset_end_value_w(const Set * s) {
  return floatset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
double floatset_start_value_w(const Set * s) {
  return floatset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int floatset_value_n_w(const Set * s, int n, double *_out) {
  double r;
  if (!floatset_value_n(s, n, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
double * floatset_values_w(const Set * s, int * count) {
  return floatset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
double floatspan_lower_w(const Span * s) {
  return floatspan_lower(s);
}

EMSCRIPTEN_KEEPALIVE
double floatspan_upper_w(const Span * s) {
  return floatspan_upper(s);
}

EMSCRIPTEN_KEEPALIVE
double floatspan_width_w(const Span * s) {
  return floatspan_width(s);
}

EMSCRIPTEN_KEEPALIVE
double floatspanset_lower_w(const SpanSet * ss) {
  return floatspanset_lower(ss);
}

EMSCRIPTEN_KEEPALIVE
double floatspanset_upper_w(const SpanSet * ss) {
  return floatspanset_upper(ss);
}

EMSCRIPTEN_KEEPALIVE
double floatspanset_width_w(const SpanSet * ss, int boundspan) {
  return floatspanset_width(ss, (bool) boundspan);
}

EMSCRIPTEN_KEEPALIVE
int32 intset_end_value_w(const Set * s) {
  return intset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
int32 intset_start_value_w(const Set * s) {
  return intset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int intset_value_n_w(const Set * s, int n, int *_out) {
  int32 r;
  if (!intset_value_n(s, n, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int32 * intset_values_w(const Set * s, int * count) {
  return intset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
int32 intspan_lower_w(const Span * s) {
  return intspan_lower(s);
}

EMSCRIPTEN_KEEPALIVE
int32 intspan_upper_w(const Span * s) {
  return intspan_upper(s);
}

EMSCRIPTEN_KEEPALIVE
int32 intspan_width_w(const Span * s) {
  return intspan_width(s);
}

EMSCRIPTEN_KEEPALIVE
int32 intspanset_lower_w(const SpanSet * ss) {
  return intspanset_lower(ss);
}

EMSCRIPTEN_KEEPALIVE
int32 intspanset_upper_w(const SpanSet * ss) {
  return intspanset_upper(ss);
}

EMSCRIPTEN_KEEPALIVE
int32 intspanset_width_w(const SpanSet * ss, int boundspan) {
  return intspanset_width(ss, (bool) boundspan);
}

EMSCRIPTEN_KEEPALIVE
uint32 set_hash_w(const Set * s) {
  return set_hash(s);
}

EMSCRIPTEN_KEEPALIVE
uint64 set_hash_extended_w(const Set * s, uint64 seed) {
  return set_hash_extended(s, seed);
}

EMSCRIPTEN_KEEPALIVE
int set_mem_size_w(const Set * s) {
  return set_mem_size(s);
}

EMSCRIPTEN_KEEPALIVE
int set_num_values_w(const Set * s) {
  return set_num_values(s);
}

EMSCRIPTEN_KEEPALIVE
uint32 span_hash_w(const Span * s) {
  return span_hash(s);
}

EMSCRIPTEN_KEEPALIVE
uint64 span_hash_extended_w(const Span * s, uint64 seed) {
  return span_hash_extended(s, seed);
}

EMSCRIPTEN_KEEPALIVE
int span_lower_inc_w(const Span * s) {
  return (int) span_lower_inc(s);
}

EMSCRIPTEN_KEEPALIVE
int span_upper_inc_w(const Span * s) {
  return (int) span_upper_inc(s);
}

EMSCRIPTEN_KEEPALIVE
Span * spanset_end_span_w(const SpanSet * ss) {
  return spanset_end_span(ss);
}

EMSCRIPTEN_KEEPALIVE
uint32 spanset_hash_w(const SpanSet * ss) {
  return spanset_hash(ss);
}

EMSCRIPTEN_KEEPALIVE
uint64 spanset_hash_extended_w(const SpanSet * ss, uint64 seed) {
  return spanset_hash_extended(ss, seed);
}

EMSCRIPTEN_KEEPALIVE
int spanset_lower_inc_w(const SpanSet * ss) {
  return (int) spanset_lower_inc(ss);
}

EMSCRIPTEN_KEEPALIVE
int spanset_mem_size_w(const SpanSet * ss) {
  return spanset_mem_size(ss);
}

EMSCRIPTEN_KEEPALIVE
int spanset_num_spans_w(const SpanSet * ss) {
  return spanset_num_spans(ss);
}

EMSCRIPTEN_KEEPALIVE
Span * spanset_span_w(const SpanSet * ss) {
  return spanset_span(ss);
}

EMSCRIPTEN_KEEPALIVE
Span * spanset_span_n_w(const SpanSet * ss, int i) {
  return spanset_span_n(ss, i);
}

EMSCRIPTEN_KEEPALIVE
Span ** spanset_spanarr_w(const SpanSet * ss, int * count) {
  return spanset_spanarr(ss, count);
}

EMSCRIPTEN_KEEPALIVE
Span * spanset_start_span_w(const SpanSet * ss) {
  return spanset_start_span(ss);
}

EMSCRIPTEN_KEEPALIVE
int spanset_upper_inc_w(const SpanSet * ss) {
  return (int) spanset_upper_inc(ss);
}

EMSCRIPTEN_KEEPALIVE
char * textset_end_value_w(const Set * s) {
  text *_t = textset_end_value(s);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * textset_start_value_w(const Set * s) {
  text *_t = textset_start_value(s);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
int textset_value_n_w(const Set * s, int n, char * *_out) {
  text * r;
  if (!textset_value_n(s, n, &r)) return 0;
  *_out = text_to_cstring(r);
  free(r);
  return 1;
}

EMSCRIPTEN_KEEPALIVE
text ** textset_values_w(const Set * s, int * count) {
  return textset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
long long tstzset_end_value_w(const Set * s) {
  return tstzset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
long long tstzset_start_value_w(const Set * s) {
  return tstzset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int tstzset_value_n_w(const Set * s, int n, long long *_out) {
  TimestampTz r;
  if (!tstzset_value_n(s, n, &r)) return 0;
  *_out = (long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
TimestampTz * tstzset_values_w(const Set * s, int * count) {
  return tstzset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
Interval * tstzspan_duration_w(const Span * s) {
  return tstzspan_duration(s);
}

EMSCRIPTEN_KEEPALIVE
long long tstzspan_lower_w(const Span * s) {
  return tstzspan_lower(s);
}

EMSCRIPTEN_KEEPALIVE
long long tstzspan_upper_w(const Span * s) {
  return tstzspan_upper(s);
}

EMSCRIPTEN_KEEPALIVE
Interval * tstzspanset_duration_w(const SpanSet * ss, int boundspan) {
  return tstzspanset_duration(ss, (bool) boundspan);
}

EMSCRIPTEN_KEEPALIVE
long long tstzspanset_end_timestamptz_w(const SpanSet * ss) {
  return tstzspanset_end_timestamptz(ss);
}

EMSCRIPTEN_KEEPALIVE
long long tstzspanset_lower_w(const SpanSet * ss) {
  return tstzspanset_lower(ss);
}

EMSCRIPTEN_KEEPALIVE
int tstzspanset_num_timestamps_w(const SpanSet * ss) {
  return tstzspanset_num_timestamps(ss);
}

EMSCRIPTEN_KEEPALIVE
long long tstzspanset_start_timestamptz_w(const SpanSet * ss) {
  return tstzspanset_start_timestamptz(ss);
}

EMSCRIPTEN_KEEPALIVE
Set * tstzspanset_timestamps_w(const SpanSet * ss) {
  return tstzspanset_timestamps(ss);
}

EMSCRIPTEN_KEEPALIVE
int tstzspanset_timestamptz_n_w(const SpanSet * ss, int n, long long *_out) {
  TimestampTz r;
  if (!tstzspanset_timestamptz_n(ss, n, &r)) return 0;
  *_out = (long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
long long tstzspanset_upper_w(const SpanSet * ss) {
  return tstzspanset_upper(ss);
}

EMSCRIPTEN_KEEPALIVE
Set * bigintset_scale_w(const Set * s, int64 width) {
  return bigintset_scale(s, width);
}

EMSCRIPTEN_KEEPALIVE
Set * bigintset_shift_scale_w(const Set * s, int64 shift, int64 width) {
  return bigintset_shift_scale(s, shift, width);
}

EMSCRIPTEN_KEEPALIVE
Set * bigintset_shift_w(const Set * s, int64 shift) {
  return bigintset_shift(s, shift);
}

EMSCRIPTEN_KEEPALIVE
Span * bigintspan_scale_w(const Span * s, int64 width) {
  return bigintspan_scale(s, width);
}

EMSCRIPTEN_KEEPALIVE
Span * bigintspan_shift_scale_w(const Span * s, int64 shift, int64 width) {
  return bigintspan_shift_scale(s, shift, width);
}

EMSCRIPTEN_KEEPALIVE
Span * bigintspan_shift_w(const Span * s, int64 shift) {
  return bigintspan_shift(s, shift);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * bigintspanset_scale_w(const SpanSet * ss, int64 width) {
  return bigintspanset_scale(ss, width);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * bigintspanset_shift_scale_w(const SpanSet * ss, int64 shift, int64 width) {
  return bigintspanset_shift_scale(ss, shift, width);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * bigintspanset_shift_w(const SpanSet * ss, int64 shift) {
  return bigintspanset_shift(ss, shift);
}

EMSCRIPTEN_KEEPALIVE
Set * dateset_scale_w(const Set * s, int width) {
  return dateset_scale(s, width);
}

EMSCRIPTEN_KEEPALIVE
Set * dateset_shift_scale_w(const Set * s, int shift, int width) {
  return dateset_shift_scale(s, shift, width);
}

EMSCRIPTEN_KEEPALIVE
Set * dateset_shift_w(const Set * s, int shift) {
  return dateset_shift(s, shift);
}

EMSCRIPTEN_KEEPALIVE
Span * datespan_scale_w(const Span * s, int width) {
  return datespan_scale(s, width);
}

EMSCRIPTEN_KEEPALIVE
Span * datespan_shift_scale_w(const Span * s, int shift, int width) {
  return datespan_shift_scale(s, shift, width);
}

EMSCRIPTEN_KEEPALIVE
Span * datespan_shift_w(const Span * s, int shift) {
  return datespan_shift(s, shift);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * datespanset_scale_w(const SpanSet * ss, int width) {
  return datespanset_scale(ss, width);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * datespanset_shift_scale_w(const SpanSet * ss, int shift, int width) {
  return datespanset_shift_scale(ss, shift, width);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * datespanset_shift_w(const SpanSet * ss, int shift) {
  return datespanset_shift(ss, shift);
}

EMSCRIPTEN_KEEPALIVE
Set * floatset_ceil_w(const Set * s) {
  return floatset_ceil(s);
}

EMSCRIPTEN_KEEPALIVE
Set * floatset_degrees_w(const Set * s, int normalize) {
  return floatset_degrees(s, (bool) normalize);
}

EMSCRIPTEN_KEEPALIVE
Set * floatset_floor_w(const Set * s) {
  return floatset_floor(s);
}

EMSCRIPTEN_KEEPALIVE
Set * floatset_radians_w(const Set * s) {
  return floatset_radians(s);
}

EMSCRIPTEN_KEEPALIVE
Set * floatset_scale_w(const Set * s, double width) {
  return floatset_scale(s, width);
}

EMSCRIPTEN_KEEPALIVE
Set * floatset_shift_scale_w(const Set * s, double shift, double width) {
  return floatset_shift_scale(s, shift, width);
}

EMSCRIPTEN_KEEPALIVE
Set * floatset_shift_w(const Set * s, double shift) {
  return floatset_shift(s, shift);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_ceil_w(const Span * s) {
  return floatspan_ceil(s);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_degrees_w(const Span * s, int normalize) {
  return floatspan_degrees(s, (bool) normalize);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_floor_w(const Span * s) {
  return floatspan_floor(s);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_radians_w(const Span * s) {
  return floatspan_radians(s);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_round_w(const Span * s, int maxdd) {
  return floatspan_round(s, maxdd);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_scale_w(const Span * s, double width) {
  return floatspan_scale(s, width);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_shift_scale_w(const Span * s, double shift, double width) {
  return floatspan_shift_scale(s, shift, width);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_shift_w(const Span * s, double shift) {
  return floatspan_shift(s, shift);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * floatspanset_ceil_w(const SpanSet * ss) {
  return floatspanset_ceil(ss);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * floatspanset_floor_w(const SpanSet * ss) {
  return floatspanset_floor(ss);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * floatspanset_degrees_w(const SpanSet * ss, int normalize) {
  return floatspanset_degrees(ss, (bool) normalize);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * floatspanset_radians_w(const SpanSet * ss) {
  return floatspanset_radians(ss);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * floatspanset_round_w(const SpanSet * ss, int maxdd) {
  return floatspanset_round(ss, maxdd);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * floatspanset_scale_w(const SpanSet * ss, double width) {
  return floatspanset_scale(ss, width);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * floatspanset_shift_scale_w(const SpanSet * ss, double shift, double width) {
  return floatspanset_shift_scale(ss, shift, width);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * floatspanset_shift_w(const SpanSet * ss, double shift) {
  return floatspanset_shift(ss, shift);
}

EMSCRIPTEN_KEEPALIVE
Set * intset_scale_w(const Set * s, int32 width) {
  return intset_scale(s, width);
}

EMSCRIPTEN_KEEPALIVE
Set * intset_shift_scale_w(const Set * s, int32 shift, int32 width) {
  return intset_shift_scale(s, shift, width);
}

EMSCRIPTEN_KEEPALIVE
Set * intset_shift_w(const Set * s, int32 shift) {
  return intset_shift(s, shift);
}

EMSCRIPTEN_KEEPALIVE
Span * intspan_scale_w(const Span * s, int32 width) {
  return intspan_scale(s, width);
}

EMSCRIPTEN_KEEPALIVE
Span * intspan_shift_scale_w(const Span * s, int32 shift, int32 width) {
  return intspan_shift_scale(s, shift, width);
}

EMSCRIPTEN_KEEPALIVE
Span * intspan_shift_w(const Span * s, int32 shift) {
  return intspan_shift(s, shift);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intspanset_scale_w(const SpanSet * ss, int32 width) {
  return intspanset_scale(ss, width);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intspanset_shift_scale_w(const SpanSet * ss, int32 shift, int32 width) {
  return intspanset_shift_scale(ss, shift, width);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intspanset_shift_w(const SpanSet * ss, int32 shift) {
  return intspanset_shift(ss, shift);
}

EMSCRIPTEN_KEEPALIVE
Span * tstzspan_expand_w(const Span * s, const Interval * interv) {
  return tstzspan_expand(s, interv);
}

EMSCRIPTEN_KEEPALIVE
Set * set_round_w(const Set * s, int maxdd) {
  return set_round(s, maxdd);
}

EMSCRIPTEN_KEEPALIVE
Set * textcat_text_textset_w(const char * txt, const Set * s) {
  text *_txt_txt = cstring_to_text(txt);
  Set * _r = textcat_text_textset(_txt_txt, s);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * textcat_textset_text_w(const Set * s, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Set * _r = textcat_textset_text(s, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * textset_initcap_w(const Set * s) {
  return textset_initcap(s);
}

EMSCRIPTEN_KEEPALIVE
Set * textset_lower_w(const Set * s) {
  return textset_lower(s);
}

EMSCRIPTEN_KEEPALIVE
Set * textset_upper_w(const Set * s) {
  return textset_upper(s);
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_tprecision_w(long long t, const Interval * duration, long long torigin, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  long long _r = timestamptz_tprecision((TimestampTz) t, duration, (TimestampTz) torigin, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * tstzset_scale_w(const Set * s, const Interval * duration) {
  return tstzset_scale(s, duration);
}

EMSCRIPTEN_KEEPALIVE
Set * tstzset_shift_w(const Set * s, const Interval * shift) {
  return tstzset_shift(s, shift);
}

EMSCRIPTEN_KEEPALIVE
Set * tstzset_shift_scale_w(const Set * s, const Interval * shift, const Interval * duration) {
  return tstzset_shift_scale(s, shift, duration);
}

EMSCRIPTEN_KEEPALIVE
Set * tstzset_tprecision_w(const Set * s, const Interval * duration, long long torigin, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  Set * _r = tstzset_tprecision(s, duration, (TimestampTz) torigin, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Span * tstzspan_scale_w(const Span * s, const Interval * duration) {
  return tstzspan_scale(s, duration);
}

EMSCRIPTEN_KEEPALIVE
Span * tstzspan_shift_w(const Span * s, const Interval * shift) {
  return tstzspan_shift(s, shift);
}

EMSCRIPTEN_KEEPALIVE
Span * tstzspan_shift_scale_w(const Span * s, const Interval * shift, const Interval * duration) {
  return tstzspan_shift_scale(s, shift, duration);
}

EMSCRIPTEN_KEEPALIVE
Span * tstzspan_tprecision_w(const Span * s, const Interval * duration, long long torigin, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  Span * _r = tstzspan_tprecision(s, duration, (TimestampTz) torigin, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
SpanSet * tstzspanset_scale_w(const SpanSet * ss, const Interval * duration) {
  return tstzspanset_scale(ss, duration);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * tstzspanset_shift_w(const SpanSet * ss, const Interval * shift) {
  return tstzspanset_shift(ss, shift);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * tstzspanset_shift_scale_w(const SpanSet * ss, const Interval * shift, const Interval * duration) {
  return tstzspanset_shift_scale(ss, shift, duration);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * tstzspanset_tprecision_w(const SpanSet * ss, const Interval * duration, long long torigin, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  SpanSet * _r = tstzspanset_tprecision(ss, duration, (TimestampTz) torigin, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int set_cmp_w(const Set * s1, const Set * s2) {
  return set_cmp(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int set_eq_w(const Set * s1, const Set * s2) {
  return (int) set_eq(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int set_ge_w(const Set * s1, const Set * s2) {
  return (int) set_ge(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int set_gt_w(const Set * s1, const Set * s2) {
  return (int) set_gt(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int set_le_w(const Set * s1, const Set * s2) {
  return (int) set_le(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int set_lt_w(const Set * s1, const Set * s2) {
  return (int) set_lt(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int set_ne_w(const Set * s1, const Set * s2) {
  return (int) set_ne(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
uint8 * set_sortkey_w(const Set * s, size_t * size) {
  return set_sortkey(s, size);
}

EMSCRIPTEN_KEEPALIVE
int span_cmp_w(const Span * s1, const Span * s2) {
  return span_cmp(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int span_eq_w(const Span * s1, const Span * s2) {
  return (int) span_eq(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int span_ge_w(const Span * s1, const Span * s2) {
  return (int) span_ge(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int span_gt_w(const Span * s1, const Span * s2) {
  return (int) span_gt(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int span_le_w(const Span * s1, const Span * s2) {
  return (int) span_le(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int span_lt_w(const Span * s1, const Span * s2) {
  return (int) span_lt(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int span_ne_w(const Span * s1, const Span * s2) {
  return (int) span_ne(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
uint8 * span_sortkey_w(const Span * s, size_t * size) {
  return span_sortkey(s, size);
}

EMSCRIPTEN_KEEPALIVE
int spanset_cmp_w(const SpanSet * ss1, const SpanSet * ss2) {
  return spanset_cmp(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int spanset_eq_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) spanset_eq(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int spanset_ge_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) spanset_ge(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int spanset_gt_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) spanset_gt(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int spanset_le_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) spanset_le(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int spanset_lt_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) spanset_lt(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int spanset_ne_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) spanset_ne(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
uint8 * spanset_sortkey_w(const SpanSet * ss, size_t * size) {
  return spanset_sortkey(ss, size);
}

EMSCRIPTEN_KEEPALIVE
Span * set_spans_w(const Set * s, int * count) {
  return set_spans(s, count);
}

EMSCRIPTEN_KEEPALIVE
Span * set_merge_each_n_spans_w(const Set * s, int elems_per_span, int * count) {
  return set_merge_each_n_spans(s, elems_per_span, count);
}

EMSCRIPTEN_KEEPALIVE
Span * set_merge_n_spans_w(const Set * s, int span_count, int * count) {
  return set_merge_n_spans(s, span_count, count);
}

EMSCRIPTEN_KEEPALIVE
Span * set_merge_query_spans_w(const Set * s, const Span * query, int * count) {
  return set_merge_query_spans(s, query, count);
}

EMSCRIPTEN_KEEPALIVE
Span * set_split_each_n_spans_w(const Set * s, int elems_per_span, int * count) {
  return set_split_each_n_spans(s, elems_per_span, count);
}

EMSCRIPTEN_KEEPALIVE
Span * set_split_n_spans_w(const Set * s, int span_count, int * count) {
  return set_split_n_spans(s, span_count, count);
}

EMSCRIPTEN_KEEPALIVE
Span * spanset_spans_w(const SpanSet * ss, int * count) {
  return spanset_spans(ss, count);
}

EMSCRIPTEN_KEEPALIVE
Span * spanset_merge_each_n_spans_w(const SpanSet * ss, int elems_per_span, int * count) {
  return spanset_merge_each_n_spans(ss, elems_per_span, count);
}

EMSCRIPTEN_KEEPALIVE
Span * spanset_merge_n_spans_w(const SpanSet * ss, int span_count, int * count) {
  return spanset_merge_n_spans(ss, span_count, count);
}

EMSCRIPTEN_KEEPALIVE
Span * spanset_merge_query_spans_w(const SpanSet * ss, const Span * query, int * count) {
  return spanset_merge_query_spans(ss, query, count);
}

EMSCRIPTEN_KEEPALIVE
Span * spanset_split_each_n_spans_w(const SpanSet * ss, int elems_per_span, int * count) {
  return spanset_split_each_n_spans(ss, elems_per_span, count);
}

EMSCRIPTEN_KEEPALIVE
Span * spanset_split_n_spans_w(const SpanSet * ss, int span_count, int * count) {
  return spanset_split_n_spans(ss, span_count, count);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_span_bigint_w(const Span * s, int64 i) {
  return (int) adjacent_span_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_span_date_w(const Span * s, DateADT d) {
  return (int) adjacent_span_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_span_float_w(const Span * s, double d) {
  return (int) adjacent_span_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_span_int_w(const Span * s, int32 i) {
  return (int) adjacent_span_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_span_span_w(const Span * s1, const Span * s2) {
  return (int) adjacent_span_span(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_span_spanset_w(const Span * s, const SpanSet * ss) {
  return (int) adjacent_span_spanset(s, ss);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_span_timestamptz_w(const Span * s, long long t) {
  return (int) adjacent_span_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_bigint_span_w(int64 i, const Span * s) {
  return (int) adjacent_bigint_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_bigint_spanset_w(int64 i, const SpanSet * ss) {
  return (int) adjacent_bigint_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_date_span_w(DateADT d, const Span * s) {
  return (int) adjacent_date_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_date_spanset_w(DateADT d, const SpanSet * ss) {
  return (int) adjacent_date_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_float_span_w(double d, const Span * s) {
  return (int) adjacent_float_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_float_spanset_w(double d, const SpanSet * ss) {
  return (int) adjacent_float_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_int_span_w(int32 i, const Span * s) {
  return (int) adjacent_int_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_int_spanset_w(int32 i, const SpanSet * ss) {
  return (int) adjacent_int_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_timestamptz_span_w(long long t, const Span * s) {
  return (int) adjacent_timestamptz_span((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_timestamptz_spanset_w(long long t, const SpanSet * ss) {
  return (int) adjacent_timestamptz_spanset((TimestampTz) t, ss);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_spanset_bigint_w(const SpanSet * ss, int64 i) {
  return (int) adjacent_spanset_bigint(ss, i);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_spanset_date_w(const SpanSet * ss, DateADT d) {
  return (int) adjacent_spanset_date(ss, d);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_spanset_float_w(const SpanSet * ss, double d) {
  return (int) adjacent_spanset_float(ss, d);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_spanset_int_w(const SpanSet * ss, int32 i) {
  return (int) adjacent_spanset_int(ss, i);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_spanset_timestamptz_w(const SpanSet * ss, long long t) {
  return (int) adjacent_spanset_timestamptz(ss, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_spanset_span_w(const SpanSet * ss, const Span * s) {
  return (int) adjacent_spanset_span(ss, s);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_spanset_spanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) adjacent_spanset_spanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int contained_bigint_set_w(int64 i, const Set * s) {
  return (int) contained_bigint_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_bigint_span_w(int64 i, const Span * s) {
  return (int) contained_bigint_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_bigint_spanset_w(int64 i, const SpanSet * ss) {
  return (int) contained_bigint_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
int contained_date_set_w(DateADT d, const Set * s) {
  return (int) contained_date_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_date_span_w(DateADT d, const Span * s) {
  return (int) contained_date_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_date_spanset_w(DateADT d, const SpanSet * ss) {
  return (int) contained_date_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
int contained_float_set_w(double d, const Set * s) {
  return (int) contained_float_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_float_span_w(double d, const Span * s) {
  return (int) contained_float_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_float_spanset_w(double d, const SpanSet * ss) {
  return (int) contained_float_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
int contained_int_set_w(int32 i, const Set * s) {
  return (int) contained_int_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_int_span_w(int32 i, const Span * s) {
  return (int) contained_int_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_int_spanset_w(int32 i, const SpanSet * ss) {
  return (int) contained_int_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
int contained_set_set_w(const Set * s1, const Set * s2) {
  return (int) contained_set_set(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int contained_span_span_w(const Span * s1, const Span * s2) {
  return (int) contained_span_span(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int contained_span_spanset_w(const Span * s, const SpanSet * ss) {
  return (int) contained_span_spanset(s, ss);
}

EMSCRIPTEN_KEEPALIVE
int contained_spanset_span_w(const SpanSet * ss, const Span * s) {
  return (int) contained_spanset_span(ss, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_spanset_spanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) contained_spanset_spanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int contained_text_set_w(const char * txt, const Set * s) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = (int) contained_text_set(_txt_txt, s);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int contained_timestamptz_set_w(long long t, const Set * s) {
  return (int) contained_timestamptz_set((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_timestamptz_span_w(long long t, const Span * s) {
  return (int) contained_timestamptz_span((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_timestamptz_spanset_w(long long t, const SpanSet * ss) {
  return (int) contained_timestamptz_spanset((TimestampTz) t, ss);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_bigint_w(const Set * s, int64 i) {
  return (int) contains_set_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_date_w(const Set * s, DateADT d) {
  return (int) contains_set_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_float_w(const Set * s, double d) {
  return (int) contains_set_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_int_w(const Set * s, int32 i) {
  return (int) contains_set_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_set_w(const Set * s1, const Set * s2) {
  return (int) contains_set_set(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_text_w(const Set * s, const char * t) {
  text *_txt_t = cstring_to_text(t);
  int _r = (int) contains_set_text(s, _txt_t);
  free(_txt_t);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int contains_set_timestamptz_w(const Set * s, long long t) {
  return (int) contains_set_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int contains_span_bigint_w(const Span * s, int64 i) {
  return (int) contains_span_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
int contains_span_date_w(const Span * s, DateADT d) {
  return (int) contains_span_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
int contains_span_float_w(const Span * s, double d) {
  return (int) contains_span_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
int contains_span_int_w(const Span * s, int32 i) {
  return (int) contains_span_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
int contains_span_span_w(const Span * s1, const Span * s2) {
  return (int) contains_span_span(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int contains_span_spanset_w(const Span * s, const SpanSet * ss) {
  return (int) contains_span_spanset(s, ss);
}

EMSCRIPTEN_KEEPALIVE
int contains_span_timestamptz_w(const Span * s, long long t) {
  return (int) contains_span_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int contains_spanset_bigint_w(const SpanSet * ss, int64 i) {
  return (int) contains_spanset_bigint(ss, i);
}

EMSCRIPTEN_KEEPALIVE
int contains_spanset_date_w(const SpanSet * ss, DateADT d) {
  return (int) contains_spanset_date(ss, d);
}

EMSCRIPTEN_KEEPALIVE
int contains_spanset_float_w(const SpanSet * ss, double d) {
  return (int) contains_spanset_float(ss, d);
}

EMSCRIPTEN_KEEPALIVE
int contains_spanset_int_w(const SpanSet * ss, int32 i) {
  return (int) contains_spanset_int(ss, i);
}

EMSCRIPTEN_KEEPALIVE
int contains_spanset_span_w(const SpanSet * ss, const Span * s) {
  return (int) contains_spanset_span(ss, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_spanset_spanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) contains_spanset_spanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int contains_spanset_timestamptz_w(const SpanSet * ss, long long t) {
  return (int) contains_spanset_timestamptz(ss, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_set_set_w(const Set * s1, const Set * s2) {
  return (int) overlaps_set_set(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_span_span_w(const Span * s1, const Span * s2) {
  return (int) overlaps_span_span(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_span_spanset_w(const Span * s, const SpanSet * ss) {
  return (int) overlaps_span_spanset(s, ss);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_spanset_span_w(const SpanSet * ss, const Span * s) {
  return (int) overlaps_spanset_span(ss, s);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_spanset_spanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) overlaps_spanset_spanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int same_span_span_w(const Span * s1, const Span * s2) {
  return (int) same_span_span(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int after_date_set_w(DateADT d, const Set * s) {
  return (int) after_date_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
int after_date_span_w(DateADT d, const Span * s) {
  return (int) after_date_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
int after_date_spanset_w(DateADT d, const SpanSet * ss) {
  return (int) after_date_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
int after_set_date_w(const Set * s, DateADT d) {
  return (int) after_set_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
int after_set_timestamptz_w(const Set * s, long long t) {
  return (int) after_set_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int after_span_date_w(const Span * s, DateADT d) {
  return (int) after_span_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
int after_span_timestamptz_w(const Span * s, long long t) {
  return (int) after_span_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int after_spanset_date_w(const SpanSet * ss, DateADT d) {
  return (int) after_spanset_date(ss, d);
}

EMSCRIPTEN_KEEPALIVE
int after_spanset_timestamptz_w(const SpanSet * ss, long long t) {
  return (int) after_spanset_timestamptz(ss, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int after_timestamptz_set_w(long long t, const Set * s) {
  return (int) after_timestamptz_set((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
int after_timestamptz_span_w(long long t, const Span * s) {
  return (int) after_timestamptz_span((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
int after_timestamptz_spanset_w(long long t, const SpanSet * ss) {
  return (int) after_timestamptz_spanset((TimestampTz) t, ss);
}

EMSCRIPTEN_KEEPALIVE
int before_date_set_w(DateADT d, const Set * s) {
  return (int) before_date_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
int before_date_span_w(DateADT d, const Span * s) {
  return (int) before_date_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
int before_date_spanset_w(DateADT d, const SpanSet * ss) {
  return (int) before_date_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
int before_set_date_w(const Set * s, DateADT d) {
  return (int) before_set_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
int before_set_timestamptz_w(const Set * s, long long t) {
  return (int) before_set_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int before_span_date_w(const Span * s, DateADT d) {
  return (int) before_span_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
int before_span_timestamptz_w(const Span * s, long long t) {
  return (int) before_span_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int before_spanset_date_w(const SpanSet * ss, DateADT d) {
  return (int) before_spanset_date(ss, d);
}

EMSCRIPTEN_KEEPALIVE
int before_spanset_timestamptz_w(const SpanSet * ss, long long t) {
  return (int) before_spanset_timestamptz(ss, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int before_timestamptz_set_w(long long t, const Set * s) {
  return (int) before_timestamptz_set((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
int before_timestamptz_span_w(long long t, const Span * s) {
  return (int) before_timestamptz_span((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
int before_timestamptz_spanset_w(long long t, const SpanSet * ss) {
  return (int) before_timestamptz_spanset((TimestampTz) t, ss);
}

EMSCRIPTEN_KEEPALIVE
int left_bigint_set_w(int64 i, const Set * s) {
  return (int) left_bigint_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
int left_bigint_span_w(int64 i, const Span * s) {
  return (int) left_bigint_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
int left_bigint_spanset_w(int64 i, const SpanSet * ss) {
  return (int) left_bigint_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
int left_float_set_w(double d, const Set * s) {
  return (int) left_float_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
int left_float_span_w(double d, const Span * s) {
  return (int) left_float_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
int left_float_spanset_w(double d, const SpanSet * ss) {
  return (int) left_float_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
int left_int_set_w(int32 i, const Set * s) {
  return (int) left_int_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
int left_int_span_w(int32 i, const Span * s) {
  return (int) left_int_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
int left_int_spanset_w(int32 i, const SpanSet * ss) {
  return (int) left_int_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
int left_set_bigint_w(const Set * s, int64 i) {
  return (int) left_set_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
int left_set_float_w(const Set * s, double d) {
  return (int) left_set_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
int left_set_int_w(const Set * s, int32 i) {
  return (int) left_set_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
int left_set_set_w(const Set * s1, const Set * s2) {
  return (int) left_set_set(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int left_set_text_w(const Set * s, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = (int) left_set_text(s, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int left_span_bigint_w(const Span * s, int64 i) {
  return (int) left_span_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
int left_span_float_w(const Span * s, double d) {
  return (int) left_span_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
int left_span_int_w(const Span * s, int32 i) {
  return (int) left_span_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
int left_span_span_w(const Span * s1, const Span * s2) {
  return (int) left_span_span(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int left_span_spanset_w(const Span * s, const SpanSet * ss) {
  return (int) left_span_spanset(s, ss);
}

EMSCRIPTEN_KEEPALIVE
int left_spanset_bigint_w(const SpanSet * ss, int64 i) {
  return (int) left_spanset_bigint(ss, i);
}

EMSCRIPTEN_KEEPALIVE
int left_spanset_float_w(const SpanSet * ss, double d) {
  return (int) left_spanset_float(ss, d);
}

EMSCRIPTEN_KEEPALIVE
int left_spanset_int_w(const SpanSet * ss, int32 i) {
  return (int) left_spanset_int(ss, i);
}

EMSCRIPTEN_KEEPALIVE
int left_spanset_span_w(const SpanSet * ss, const Span * s) {
  return (int) left_spanset_span(ss, s);
}

EMSCRIPTEN_KEEPALIVE
int left_spanset_spanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) left_spanset_spanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int left_text_set_w(const char * txt, const Set * s) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = (int) left_text_set(_txt_txt, s);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int overafter_date_set_w(DateADT d, const Set * s) {
  return (int) overafter_date_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
int overafter_date_span_w(DateADT d, const Span * s) {
  return (int) overafter_date_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
int overafter_date_spanset_w(DateADT d, const SpanSet * ss) {
  return (int) overafter_date_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
int overafter_set_date_w(const Set * s, DateADT d) {
  return (int) overafter_set_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
int overafter_set_timestamptz_w(const Set * s, long long t) {
  return (int) overafter_set_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int overafter_span_date_w(const Span * s, DateADT d) {
  return (int) overafter_span_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
int overafter_span_timestamptz_w(const Span * s, long long t) {
  return (int) overafter_span_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int overafter_spanset_date_w(const SpanSet * ss, DateADT d) {
  return (int) overafter_spanset_date(ss, d);
}

EMSCRIPTEN_KEEPALIVE
int overafter_spanset_timestamptz_w(const SpanSet * ss, long long t) {
  return (int) overafter_spanset_timestamptz(ss, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int overafter_timestamptz_set_w(long long t, const Set * s) {
  return (int) overafter_timestamptz_set((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
int overafter_timestamptz_span_w(long long t, const Span * s) {
  return (int) overafter_timestamptz_span((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
int overafter_timestamptz_spanset_w(long long t, const SpanSet * ss) {
  return (int) overafter_timestamptz_spanset((TimestampTz) t, ss);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_date_set_w(DateADT d, const Set * s) {
  return (int) overbefore_date_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_date_span_w(DateADT d, const Span * s) {
  return (int) overbefore_date_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_date_spanset_w(DateADT d, const SpanSet * ss) {
  return (int) overbefore_date_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_set_date_w(const Set * s, DateADT d) {
  return (int) overbefore_set_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_set_timestamptz_w(const Set * s, long long t) {
  return (int) overbefore_set_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_span_date_w(const Span * s, DateADT d) {
  return (int) overbefore_span_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_span_timestamptz_w(const Span * s, long long t) {
  return (int) overbefore_span_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_spanset_date_w(const SpanSet * ss, DateADT d) {
  return (int) overbefore_spanset_date(ss, d);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_spanset_timestamptz_w(const SpanSet * ss, long long t) {
  return (int) overbefore_spanset_timestamptz(ss, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_timestamptz_set_w(long long t, const Set * s) {
  return (int) overbefore_timestamptz_set((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_timestamptz_span_w(long long t, const Span * s) {
  return (int) overbefore_timestamptz_span((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_timestamptz_spanset_w(long long t, const SpanSet * ss) {
  return (int) overbefore_timestamptz_spanset((TimestampTz) t, ss);
}

EMSCRIPTEN_KEEPALIVE
int overleft_bigint_set_w(int64 i, const Set * s) {
  return (int) overleft_bigint_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
int overleft_bigint_span_w(int64 i, const Span * s) {
  return (int) overleft_bigint_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
int overleft_bigint_spanset_w(int64 i, const SpanSet * ss) {
  return (int) overleft_bigint_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
int overleft_float_set_w(double d, const Set * s) {
  return (int) overleft_float_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
int overleft_float_span_w(double d, const Span * s) {
  return (int) overleft_float_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
int overleft_float_spanset_w(double d, const SpanSet * ss) {
  return (int) overleft_float_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
int overleft_int_set_w(int32 i, const Set * s) {
  return (int) overleft_int_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
int overleft_int_span_w(int32 i, const Span * s) {
  return (int) overleft_int_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
int overleft_int_spanset_w(int32 i, const SpanSet * ss) {
  return (int) overleft_int_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
int overleft_set_bigint_w(const Set * s, int64 i) {
  return (int) overleft_set_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
int overleft_set_float_w(const Set * s, double d) {
  return (int) overleft_set_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
int overleft_set_int_w(const Set * s, int32 i) {
  return (int) overleft_set_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
int overleft_set_set_w(const Set * s1, const Set * s2) {
  return (int) overleft_set_set(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int overleft_set_text_w(const Set * s, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = (int) overleft_set_text(s, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int overleft_span_bigint_w(const Span * s, int64 i) {
  return (int) overleft_span_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
int overleft_span_float_w(const Span * s, double d) {
  return (int) overleft_span_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
int overleft_span_int_w(const Span * s, int32 i) {
  return (int) overleft_span_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
int overleft_span_span_w(const Span * s1, const Span * s2) {
  return (int) overleft_span_span(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int overleft_span_spanset_w(const Span * s, const SpanSet * ss) {
  return (int) overleft_span_spanset(s, ss);
}

EMSCRIPTEN_KEEPALIVE
int overleft_spanset_bigint_w(const SpanSet * ss, int64 i) {
  return (int) overleft_spanset_bigint(ss, i);
}

EMSCRIPTEN_KEEPALIVE
int overleft_spanset_float_w(const SpanSet * ss, double d) {
  return (int) overleft_spanset_float(ss, d);
}

EMSCRIPTEN_KEEPALIVE
int overleft_spanset_int_w(const SpanSet * ss, int32 i) {
  return (int) overleft_spanset_int(ss, i);
}

EMSCRIPTEN_KEEPALIVE
int overleft_spanset_span_w(const SpanSet * ss, const Span * s) {
  return (int) overleft_spanset_span(ss, s);
}

EMSCRIPTEN_KEEPALIVE
int overleft_spanset_spanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) overleft_spanset_spanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int overleft_text_set_w(const char * txt, const Set * s) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = (int) overleft_text_set(_txt_txt, s);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int overright_bigint_set_w(int64 i, const Set * s) {
  return (int) overright_bigint_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
int overright_bigint_span_w(int64 i, const Span * s) {
  return (int) overright_bigint_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
int overright_bigint_spanset_w(int64 i, const SpanSet * ss) {
  return (int) overright_bigint_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
int overright_float_set_w(double d, const Set * s) {
  return (int) overright_float_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
int overright_float_span_w(double d, const Span * s) {
  return (int) overright_float_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
int overright_float_spanset_w(double d, const SpanSet * ss) {
  return (int) overright_float_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
int overright_int_set_w(int32 i, const Set * s) {
  return (int) overright_int_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
int overright_int_span_w(int32 i, const Span * s) {
  return (int) overright_int_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
int overright_int_spanset_w(int32 i, const SpanSet * ss) {
  return (int) overright_int_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
int overright_set_bigint_w(const Set * s, int64 i) {
  return (int) overright_set_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
int overright_set_float_w(const Set * s, double d) {
  return (int) overright_set_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
int overright_set_int_w(const Set * s, int32 i) {
  return (int) overright_set_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
int overright_set_set_w(const Set * s1, const Set * s2) {
  return (int) overright_set_set(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int overright_set_text_w(const Set * s, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = (int) overright_set_text(s, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int overright_span_bigint_w(const Span * s, int64 i) {
  return (int) overright_span_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
int overright_span_float_w(const Span * s, double d) {
  return (int) overright_span_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
int overright_span_int_w(const Span * s, int32 i) {
  return (int) overright_span_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
int overright_span_span_w(const Span * s1, const Span * s2) {
  return (int) overright_span_span(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int overright_span_spanset_w(const Span * s, const SpanSet * ss) {
  return (int) overright_span_spanset(s, ss);
}

EMSCRIPTEN_KEEPALIVE
int overright_spanset_bigint_w(const SpanSet * ss, int64 i) {
  return (int) overright_spanset_bigint(ss, i);
}

EMSCRIPTEN_KEEPALIVE
int overright_spanset_float_w(const SpanSet * ss, double d) {
  return (int) overright_spanset_float(ss, d);
}

EMSCRIPTEN_KEEPALIVE
int overright_spanset_int_w(const SpanSet * ss, int32 i) {
  return (int) overright_spanset_int(ss, i);
}

EMSCRIPTEN_KEEPALIVE
int overright_spanset_span_w(const SpanSet * ss, const Span * s) {
  return (int) overright_spanset_span(ss, s);
}

EMSCRIPTEN_KEEPALIVE
int overright_spanset_spanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) overright_spanset_spanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int overright_text_set_w(const char * txt, const Set * s) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = (int) overright_text_set(_txt_txt, s);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int right_bigint_set_w(int64 i, const Set * s) {
  return (int) right_bigint_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
int right_bigint_span_w(int64 i, const Span * s) {
  return (int) right_bigint_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
int right_bigint_spanset_w(int64 i, const SpanSet * ss) {
  return (int) right_bigint_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
int right_float_set_w(double d, const Set * s) {
  return (int) right_float_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
int right_float_span_w(double d, const Span * s) {
  return (int) right_float_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
int right_float_spanset_w(double d, const SpanSet * ss) {
  return (int) right_float_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
int right_int_set_w(int32 i, const Set * s) {
  return (int) right_int_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
int right_int_span_w(int32 i, const Span * s) {
  return (int) right_int_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
int right_int_spanset_w(int32 i, const SpanSet * ss) {
  return (int) right_int_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
int right_set_bigint_w(const Set * s, int64 i) {
  return (int) right_set_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
int right_set_float_w(const Set * s, double d) {
  return (int) right_set_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
int right_set_int_w(const Set * s, int32 i) {
  return (int) right_set_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
int right_set_set_w(const Set * s1, const Set * s2) {
  return (int) right_set_set(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int right_set_text_w(const Set * s, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = (int) right_set_text(s, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int right_span_bigint_w(const Span * s, int64 i) {
  return (int) right_span_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
int right_span_float_w(const Span * s, double d) {
  return (int) right_span_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
int right_span_int_w(const Span * s, int32 i) {
  return (int) right_span_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
int right_span_span_w(const Span * s1, const Span * s2) {
  return (int) right_span_span(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int right_span_spanset_w(const Span * s, const SpanSet * ss) {
  return (int) right_span_spanset(s, ss);
}

EMSCRIPTEN_KEEPALIVE
int right_spanset_bigint_w(const SpanSet * ss, int64 i) {
  return (int) right_spanset_bigint(ss, i);
}

EMSCRIPTEN_KEEPALIVE
int right_spanset_float_w(const SpanSet * ss, double d) {
  return (int) right_spanset_float(ss, d);
}

EMSCRIPTEN_KEEPALIVE
int right_spanset_int_w(const SpanSet * ss, int32 i) {
  return (int) right_spanset_int(ss, i);
}

EMSCRIPTEN_KEEPALIVE
int right_spanset_span_w(const SpanSet * ss, const Span * s) {
  return (int) right_spanset_span(ss, s);
}

EMSCRIPTEN_KEEPALIVE
int right_spanset_spanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return (int) right_spanset_spanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int right_text_set_w(const char * txt, const Set * s) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = (int) right_text_set(_txt_txt, s);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_bigint_set_w(int64 i, const Set * s) {
  return intersection_bigint_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
Span * intersection_bigint_span_w(int64 i, const Span * s) {
  return intersection_bigint_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_bigint_spanset_w(int64 i, const SpanSet * ss) {
  return intersection_bigint_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_date_set_w(DateADT d, const Set * s) {
  return intersection_date_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
Span * intersection_date_span_w(DateADT d, const Span * s) {
  return intersection_date_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_date_spanset_w(DateADT d, const SpanSet * ss) {
  return intersection_date_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_float_set_w(double d, const Set * s) {
  return intersection_float_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
Span * intersection_float_span_w(double d, const Span * s) {
  return intersection_float_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_float_spanset_w(double d, const SpanSet * ss) {
  return intersection_float_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_int_set_w(int32 i, const Set * s) {
  return intersection_int_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
Span * intersection_int_span_w(int32 i, const Span * s) {
  return intersection_int_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_int_spanset_w(int32 i, const SpanSet * ss) {
  return intersection_int_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_bigint_w(const Set * s, int64 i) {
  return intersection_set_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_date_w(const Set * s, DateADT d) {
  return intersection_set_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_float_w(const Set * s, double d) {
  return intersection_set_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_int_w(const Set * s, int32 i) {
  return intersection_set_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_set_w(const Set * s1, const Set * s2) {
  return intersection_set_set(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_set_span_w(const Set * set, const Span * s) {
  return intersection_set_span(set, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_set_spanset_w(const Set * set, const SpanSet * ss) {
  return intersection_set_spanset(set, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_text_w(const Set * s, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Set * _r = intersection_set_text(s, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_timestamptz_w(const Set * s, long long t) {
  return intersection_set_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Span * intersection_span_bigint_w(const Span * s, int64 i) {
  return intersection_span_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
Span * intersection_span_date_w(const Span * s, DateADT d) {
  return intersection_span_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
Span * intersection_span_float_w(const Span * s, double d) {
  return intersection_span_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
Span * intersection_span_int_w(const Span * s, int32 i) {
  return intersection_span_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_span_set_w(const Span * s, const Set * set) {
  return intersection_span_set(s, set);
}

EMSCRIPTEN_KEEPALIVE
Span * intersection_span_span_w(const Span * s1, const Span * s2) {
  return intersection_span_span(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_span_spanset_w(const Span * s, const SpanSet * ss) {
  return intersection_span_spanset(s, ss);
}

EMSCRIPTEN_KEEPALIVE
Span * intersection_span_timestamptz_w(const Span * s, long long t) {
  return intersection_span_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_spanset_bigint_w(const SpanSet * ss, int64 i) {
  return intersection_spanset_bigint(ss, i);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_spanset_date_w(const SpanSet * ss, DateADT d) {
  return intersection_spanset_date(ss, d);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_spanset_float_w(const SpanSet * ss, double d) {
  return intersection_spanset_float(ss, d);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_spanset_int_w(const SpanSet * ss, int32 i) {
  return intersection_spanset_int(ss, i);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_spanset_set_w(const SpanSet * ss, const Set * set) {
  return intersection_spanset_set(ss, set);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_spanset_span_w(const SpanSet * ss, const Span * s) {
  return intersection_spanset_span(ss, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_spanset_spanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return intersection_spanset_spanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_spanset_timestamptz_w(const SpanSet * ss, long long t) {
  return intersection_spanset_timestamptz(ss, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_text_set_w(const char * txt, const Set * s) {
  text *_txt_txt = cstring_to_text(txt);
  Set * _r = intersection_text_set(_txt_txt, s);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_timestamptz_set_w(long long t, const Set * s) {
  return intersection_timestamptz_set((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
Span * intersection_timestamptz_span_w(long long t, const Span * s) {
  return intersection_timestamptz_span((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * intersection_timestamptz_spanset_w(long long t, const SpanSet * ss) {
  return intersection_timestamptz_spanset((TimestampTz) t, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_bigint_set_w(int64 i, const Set * s) {
  return minus_bigint_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_bigint_span_w(int64 i, const Span * s) {
  return minus_bigint_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_bigint_spanset_w(int64 i, const SpanSet * ss) {
  return minus_bigint_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_date_set_w(DateADT d, const Set * s) {
  return minus_date_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_date_span_w(DateADT d, const Span * s) {
  return minus_date_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_date_spanset_w(DateADT d, const SpanSet * ss) {
  return minus_date_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_float_set_w(double d, const Set * s) {
  return minus_float_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_float_span_w(double d, const Span * s) {
  return minus_float_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_float_spanset_w(double d, const SpanSet * ss) {
  return minus_float_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_int_set_w(int32 i, const Set * s) {
  return minus_int_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_int_span_w(int32 i, const Span * s) {
  return minus_int_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_int_spanset_w(int32 i, const SpanSet * ss) {
  return minus_int_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_bigint_w(const Set * s, int64 i) {
  return minus_set_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_date_w(const Set * s, DateADT d) {
  return minus_set_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_float_w(const Set * s, double d) {
  return minus_set_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_int_w(const Set * s, int32 i) {
  return minus_set_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_set_w(const Set * s1, const Set * s2) {
  return minus_set_set(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_set_span_w(const Set * set, const Span * s) {
  return minus_set_span(set, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_set_spanset_w(const Set * set, const SpanSet * ss) {
  return minus_set_spanset(set, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_text_w(const Set * s, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Set * _r = minus_set_text(s, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_timestamptz_w(const Set * s, long long t) {
  return minus_set_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_span_bigint_w(const Span * s, int64 i) {
  return minus_span_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_span_date_w(const Span * s, DateADT d) {
  return minus_span_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_span_float_w(const Span * s, double d) {
  return minus_span_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_span_int_w(const Span * s, int32 i) {
  return minus_span_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_span_set_w(const Span * s, const Set * set) {
  return minus_span_set(s, set);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_span_span_w(const Span * s1, const Span * s2) {
  return minus_span_span(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_span_spanset_w(const Span * s, const SpanSet * ss) {
  return minus_span_spanset(s, ss);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_span_timestamptz_w(const Span * s, long long t) {
  return minus_span_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_spanset_bigint_w(const SpanSet * ss, int64 i) {
  return minus_spanset_bigint(ss, i);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_spanset_date_w(const SpanSet * ss, DateADT d) {
  return minus_spanset_date(ss, d);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_spanset_float_w(const SpanSet * ss, double d) {
  return minus_spanset_float(ss, d);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_spanset_int_w(const SpanSet * ss, int32 i) {
  return minus_spanset_int(ss, i);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_spanset_set_w(const SpanSet * ss, const Set * set) {
  return minus_spanset_set(ss, set);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_spanset_span_w(const SpanSet * ss, const Span * s) {
  return minus_spanset_span(ss, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_spanset_spanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return minus_spanset_spanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_spanset_timestamptz_w(const SpanSet * ss, long long t) {
  return minus_spanset_timestamptz(ss, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_text_set_w(const char * txt, const Set * s) {
  text *_txt_txt = cstring_to_text(txt);
  Set * _r = minus_text_set(_txt_txt, s);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * minus_timestamptz_set_w(long long t, const Set * s) {
  return minus_timestamptz_set((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_timestamptz_span_w(long long t, const Span * s) {
  return minus_timestamptz_span((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * minus_timestamptz_spanset_w(long long t, const SpanSet * ss) {
  return minus_timestamptz_spanset((TimestampTz) t, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * union_bigint_set_w(int64 i, const Set * s) {
  return union_bigint_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_bigint_span_w(int64 i, const Span * s) {
  return union_bigint_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_bigint_spanset_w(int64 i, SpanSet * ss) {
  return union_bigint_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * union_date_set_w(DateADT d, const Set * s) {
  return union_date_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_date_span_w(DateADT d, const Span * s) {
  return union_date_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_date_spanset_w(DateADT d, SpanSet * ss) {
  return union_date_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * union_float_set_w(double d, const Set * s) {
  return union_float_set(d, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_float_span_w(double d, const Span * s) {
  return union_float_span(d, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_float_spanset_w(double d, SpanSet * ss) {
  return union_float_spanset(d, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * union_int_set_w(int32 i, const Set * s) {
  return union_int_set(i, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_int_span_w(int32 i, const Span * s) {
  return union_int_span(i, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_int_spanset_w(int32 i, SpanSet * ss) {
  return union_int_spanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_bigint_w(const Set * s, int64 i) {
  return union_set_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_date_w(const Set * s, DateADT d) {
  return union_set_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_float_w(const Set * s, double d) {
  return union_set_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_int_w(const Set * s, int32 i) {
  return union_set_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_set_w(const Set * s1, const Set * s2) {
  return union_set_set(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_set_span_w(const Set * set, const Span * s) {
  return union_set_span(set, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_set_spanset_w(const Set * set, const SpanSet * ss) {
  return union_set_spanset(set, ss);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_text_w(const Set * s, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Set * _r = union_set_text(s, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_timestamptz_w(const Set * s, long long t) {
  return union_set_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_span_bigint_w(const Span * s, int64 i) {
  return union_span_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_span_date_w(const Span * s, DateADT d) {
  return union_span_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_span_float_w(const Span * s, double d) {
  return union_span_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_span_int_w(const Span * s, int32 i) {
  return union_span_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_span_set_w(const Span * s, const Set * set) {
  return union_span_set(s, set);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_span_span_w(const Span * s1, const Span * s2) {
  return union_span_span(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_span_spanset_w(const Span * s, const SpanSet * ss) {
  return union_span_spanset(s, ss);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_span_timestamptz_w(const Span * s, long long t) {
  return union_span_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_spanset_bigint_w(const SpanSet * ss, int64 i) {
  return union_spanset_bigint(ss, i);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_spanset_date_w(const SpanSet * ss, DateADT d) {
  return union_spanset_date(ss, d);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_spanset_float_w(const SpanSet * ss, double d) {
  return union_spanset_float(ss, d);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_spanset_int_w(const SpanSet * ss, int32 i) {
  return union_spanset_int(ss, i);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_spanset_set_w(const SpanSet * ss, const Set * set) {
  return union_spanset_set(ss, set);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_spanset_span_w(const SpanSet * ss, const Span * s) {
  return union_spanset_span(ss, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_spanset_spanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return union_spanset_spanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_spanset_timestamptz_w(const SpanSet * ss, long long t) {
  return union_spanset_timestamptz(ss, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Set * union_text_set_w(const char * txt, const Set * s) {
  text *_txt_txt = cstring_to_text(txt);
  Set * _r = union_text_set(_txt_txt, s);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * union_timestamptz_set_w(long long t, const Set * s) {
  return union_timestamptz_set((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_timestamptz_span_w(long long t, const Span * s) {
  return union_timestamptz_span((TimestampTz) t, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * union_timestamptz_spanset_w(long long t, SpanSet * ss) {
  return union_timestamptz_spanset((TimestampTz) t, ss);
}

EMSCRIPTEN_KEEPALIVE
int64 distance_bigintset_bigintset_w(const Set * s1, const Set * s2) {
  return distance_bigintset_bigintset(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int64 distance_bigintset_bigintspan_w(const Set * set, const Span * s) {
  return distance_bigintset_bigintspan(set, s);
}

EMSCRIPTEN_KEEPALIVE
int64 distance_bigintset_bigintspanset_w(const Set * set, const SpanSet * ss) {
  return distance_bigintset_bigintspanset(set, ss);
}

EMSCRIPTEN_KEEPALIVE
int64 distance_bigintspan_bigintspan_w(const Span * s1, const Span * s2) {
  return distance_bigintspan_bigintspan(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int64 distance_bigintspanset_bigintspan_w(const SpanSet * ss, const Span * s) {
  return distance_bigintspanset_bigintspan(ss, s);
}

EMSCRIPTEN_KEEPALIVE
int64 distance_bigintspanset_bigintspanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return distance_bigintspanset_bigintspanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int distance_dateset_dateset_w(const Set * s1, const Set * s2) {
  return distance_dateset_dateset(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int distance_dateset_datespan_w(const Set * set, const Span * s) {
  return distance_dateset_datespan(set, s);
}

EMSCRIPTEN_KEEPALIVE
int distance_dateset_datespanset_w(const Set * set, const SpanSet * ss) {
  return distance_dateset_datespanset(set, ss);
}

EMSCRIPTEN_KEEPALIVE
int distance_datespan_datespan_w(const Span * s1, const Span * s2) {
  return distance_datespan_datespan(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int distance_datespanset_datespan_w(const SpanSet * ss, const Span * s) {
  return distance_datespanset_datespan(ss, s);
}

EMSCRIPTEN_KEEPALIVE
int distance_datespanset_datespanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return distance_datespanset_datespanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
double distance_floatset_floatset_w(const Set * s1, const Set * s2) {
  return distance_floatset_floatset(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
double distance_floatset_floatspan_w(const Set * set, const Span * s) {
  return distance_floatset_floatspan(set, s);
}

EMSCRIPTEN_KEEPALIVE
double distance_floatset_floatspanset_w(const Set * set, const SpanSet * ss) {
  return distance_floatset_floatspanset(set, ss);
}

EMSCRIPTEN_KEEPALIVE
double distance_floatspan_floatspan_w(const Span * s1, const Span * s2) {
  return distance_floatspan_floatspan(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
double distance_floatspanset_floatspan_w(const SpanSet * ss, const Span * s) {
  return distance_floatspanset_floatspan(ss, s);
}

EMSCRIPTEN_KEEPALIVE
double distance_floatspanset_floatspanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return distance_floatspanset_floatspanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int32 distance_intset_intset_w(const Set * s1, const Set * s2) {
  return distance_intset_intset(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int32 distance_intset_intspan_w(const Set * set, const Span * s) {
  return distance_intset_intspan(set, s);
}

EMSCRIPTEN_KEEPALIVE
int32 distance_intset_intspanset_w(const Set * set, const SpanSet * ss) {
  return distance_intset_intspanset(set, ss);
}

EMSCRIPTEN_KEEPALIVE
int32 distance_intspan_intspan_w(const Span * s1, const Span * s2) {
  return distance_intspan_intspan(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
int32 distance_intspanset_intspan_w(const SpanSet * ss, const Span * s) {
  return distance_intspanset_intspan(ss, s);
}

EMSCRIPTEN_KEEPALIVE
int32 distance_intspanset_intspanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return distance_intspanset_intspanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
int64 distance_set_bigint_w(const Set * s, int64 i) {
  return distance_set_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
int distance_set_date_w(const Set * s, DateADT d) {
  return distance_set_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
double distance_set_float_w(const Set * s, double d) {
  return distance_set_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
int32 distance_set_int_w(const Set * s, int32 i) {
  return distance_set_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_set_timestamptz_w(const Set * s, long long t) {
  return distance_set_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int64 distance_span_bigint_w(const Span * s, int64 i) {
  return distance_span_bigint(s, i);
}

EMSCRIPTEN_KEEPALIVE
int distance_span_date_w(const Span * s, DateADT d) {
  return distance_span_date(s, d);
}

EMSCRIPTEN_KEEPALIVE
double distance_span_float_w(const Span * s, double d) {
  return distance_span_float(s, d);
}

EMSCRIPTEN_KEEPALIVE
int32 distance_span_int_w(const Span * s, int32 i) {
  return distance_span_int(s, i);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_span_timestamptz_w(const Span * s, long long t) {
  return distance_span_timestamptz(s, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
int64 distance_spanset_bigint_w(const SpanSet * ss, int64 i) {
  return distance_spanset_bigint(ss, i);
}

EMSCRIPTEN_KEEPALIVE
int distance_spanset_date_w(const SpanSet * ss, DateADT d) {
  return distance_spanset_date(ss, d);
}

EMSCRIPTEN_KEEPALIVE
double distance_spanset_float_w(const SpanSet * ss, double d) {
  return distance_spanset_float(ss, d);
}

EMSCRIPTEN_KEEPALIVE
int32 distance_spanset_int_w(const SpanSet * ss, int32 i) {
  return distance_spanset_int(ss, i);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_spanset_timestamptz_w(const SpanSet * ss, long long t) {
  return distance_spanset_timestamptz(ss, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_tstzset_tstzset_w(const Set * s1, const Set * s2) {
  return distance_tstzset_tstzset(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_tstzset_tstzspan_w(const Set * set, const Span * s) {
  return distance_tstzset_tstzspan(set, s);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_tstzset_tstzspanset_w(const Set * set, const SpanSet * ss) {
  return distance_tstzset_tstzspanset(set, ss);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_tstzspan_tstzspan_w(const Span * s1, const Span * s2) {
  return distance_tstzspan_tstzspan(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_tstzspanset_tstzspan_w(const SpanSet * ss, const Span * s) {
  return distance_tstzspanset_tstzspan(ss, s);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_tstzspanset_tstzspanset_w(const SpanSet * ss1, const SpanSet * ss2) {
  return distance_tstzspanset_tstzspanset(ss1, ss2);
}

EMSCRIPTEN_KEEPALIVE
Span * bigint_extent_transfn_w(Span * state, int64 i) {
  return bigint_extent_transfn(state, i);
}

EMSCRIPTEN_KEEPALIVE
Set * bigint_union_transfn_w(Set * state, int64 i) {
  return bigint_union_transfn(state, i);
}

EMSCRIPTEN_KEEPALIVE
Span * date_extent_transfn_w(Span * state, DateADT d) {
  return date_extent_transfn(state, d);
}

EMSCRIPTEN_KEEPALIVE
Set * date_union_transfn_w(Set * state, DateADT d) {
  return date_union_transfn(state, d);
}

EMSCRIPTEN_KEEPALIVE
Span * float_extent_transfn_w(Span * state, double d) {
  return float_extent_transfn(state, d);
}

EMSCRIPTEN_KEEPALIVE
Set * float_union_transfn_w(Set * state, double d) {
  return float_union_transfn(state, d);
}

EMSCRIPTEN_KEEPALIVE
Span * int_extent_transfn_w(Span * state, int32 i) {
  return int_extent_transfn(state, i);
}

EMSCRIPTEN_KEEPALIVE
Set * int_union_transfn_w(Set * state, int32 i) {
  return int_union_transfn(state, i);
}

EMSCRIPTEN_KEEPALIVE
Span * set_extent_transfn_w(Span * state, const Set * s) {
  return set_extent_transfn(state, s);
}

EMSCRIPTEN_KEEPALIVE
Set * set_union_combinefn_w(Set * state1, Set * state2) {
  return set_union_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
Set * set_union_finalfn_w(Set * state) {
  return set_union_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
Set * set_union_transfn_w(Set * state, Set * s) {
  return set_union_transfn(state, s);
}

EMSCRIPTEN_KEEPALIVE
Set * setstate_deserialize_w(const uint8 * bytes, size_t size) {
  return setstate_deserialize(bytes, size);
}

EMSCRIPTEN_KEEPALIVE
uint8 * setstate_serialize_w(const Set * state, size_t * size_out) {
  return setstate_serialize(state, size_out);
}

EMSCRIPTEN_KEEPALIVE
Span * span_extent_transfn_w(Span * state, const Span * s) {
  return span_extent_transfn(state, s);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * span_union_transfn_w(SpanSet * state, const Span * s) {
  return span_union_transfn(state, s);
}

EMSCRIPTEN_KEEPALIVE
Span * spanset_extent_transfn_w(Span * state, const SpanSet * ss) {
  return spanset_extent_transfn(state, ss);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * spanset_union_combinefn_w(SpanSet * state1, const SpanSet * state2) {
  return spanset_union_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * spanset_union_finalfn_w(SpanSet * state) {
  return spanset_union_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * spanset_union_transfn_w(SpanSet * state, const SpanSet * ss) {
  return spanset_union_transfn(state, ss);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * spansetstate_deserialize_w(const uint8 * bytes, size_t size) {
  return spansetstate_deserialize(bytes, size);
}

EMSCRIPTEN_KEEPALIVE
uint8 * spansetstate_serialize_w(const SpanSet * state, size_t * size_out) {
  return spansetstate_serialize(state, size_out);
}

EMSCRIPTEN_KEEPALIVE
Set * text_union_transfn_w(Set * state, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Set * _r = text_union_transfn(state, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Span * timestamptz_extent_transfn_w(Span * state, long long t) {
  return timestamptz_extent_transfn(state, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Set * timestamptz_union_transfn_w(Set * state, long long t) {
  return timestamptz_union_transfn(state, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Span * span_stats_bounds_w(const SpanStats * stats, int * count) {
  return span_stats_bounds(stats, count);
}

EMSCRIPTEN_KEEPALIVE
SpanStats * span_stats_deserialize_w(const uint8 * bytes, size_t size) {
  return span_stats_deserialize(bytes, size);
}

EMSCRIPTEN_KEEPALIVE
SpanStats * span_stats_finalfn_w(const StatsState * state) {
  return span_stats_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
void span_stats_free_w(SpanStats * stats) {
  span_stats_free(stats);
}

EMSCRIPTEN_KEEPALIVE
double span_stats_joinsel_w(const SpanStats * stats1, MeosOper oper, const SpanStats * stats2) {
  return span_stats_joinsel(stats1, oper, stats2);
}

EMSCRIPTEN_KEEPALIVE
double * span_stats_lengths_w(const SpanStats * stats, int * count) {
  return span_stats_lengths(stats, count);
}

EMSCRIPTEN_KEEPALIVE
SpanStats * span_stats_make_w(const Span * spans, int count, int nbins) {
  return span_stats_make(spans, count, nbins);
}

EMSCRIPTEN_KEEPALIVE
double span_stats_sel_w(const SpanStats * stats, MeosOper oper, const Span * s) {
  return span_stats_sel(stats, oper, s);
}

EMSCRIPTEN_KEEPALIVE
uint8 * span_stats_serialize_w(const SpanStats * stats, size_t * size_out) {
  return span_stats_serialize(stats, size_out);
}

EMSCRIPTEN_KEEPALIVE
StatsState * span_stats_transfn_w(StatsState * state, const Span * s, int nbins) {
  return span_stats_transfn(state, s, nbins);
}

EMSCRIPTEN_KEEPALIVE
StatsState * stats_combinefn_w(StatsState * state1, const StatsState * state2) {
  return stats_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
StatsState * statsstate_deserialize_w(const uint8 * bytes, size_t size) {
  return statsstate_deserialize(bytes, size);
}

EMSCRIPTEN_KEEPALIVE
uint8 * statsstate_serialize_w(const StatsState * state, size_t * size_out) {
  return statsstate_serialize(state, size_out);
}

EMSCRIPTEN_KEEPALIVE
int64 bigint_get_bin_w(int64 value, int64 vsize, int64 vorigin) {
  return bigint_get_bin(value, vsize, vorigin);
}

EMSCRIPTEN_KEEPALIVE
Span * bigintspan_bins_w(const Span * s, int64 vsize, int64 vorigin, int border_inc, int * count) {
  return bigintspan_bins(s, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
Span * bigintspan_get_bin_w(int64 value, int64 vsize, int64 vorigin) {
  return bigintspan_get_bin(value, vsize, vorigin);
}

EMSCRIPTEN_KEEPALIVE
Span * bigintspanset_bins_w(const SpanSet * ss, int64 vsize, int64 vorigin, int border_inc, int * count) {
  return bigintspanset_bins(ss, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
DateADT date_get_bin_w(DateADT d, const Interval * duration, DateADT torigin) {
  return date_get_bin(d, duration, torigin);
}

EMSCRIPTEN_KEEPALIVE
Span * datespan_bins_w(const Span * s, const Interval * duration, DateADT torigin, int border_inc, int * count) {
  return datespan_bins(s, duration, torigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
Span * datespan_get_bin_w(DateADT d, const Interval * duration, DateADT torigin) {
  return datespan_get_bin(d, duration, torigin);
}

EMSCRIPTEN_KEEPALIVE
Span * datespanset_bins_w(const SpanSet * ss, const Interval * duration, DateADT torigin, int border_inc, int * count) {
  return datespanset_bins(ss, duration, torigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
double float_get_bin_w(double value, double vsize, double vorigin) {
  return float_get_bin(value, vsize, vorigin);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_bins_w(const Span * s, double vsize, double vorigin, int border_inc, int * count) {
  return floatspan_bins(s, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspan_get_bin_w(double value, double vsize, double vorigin) {
  return floatspan_get_bin(value, vsize, vorigin);
}

EMSCRIPTEN_KEEPALIVE
Span * floatspanset_bins_w(const SpanSet * ss, double vsize, double vorigin, int border_inc, int * count) {
  return floatspanset_bins(ss, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
int32 int_get_bin_w(int32 value, int32 vsize, int32 vorigin) {
  return int_get_bin(value, vsize, vorigin);
}

EMSCRIPTEN_KEEPALIVE
Span * intspan_bins_w(const Span * s, int32 vsize, int32 vorigin, int border_inc, int * count) {
  return intspan_bins(s, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
Span * intspan_get_bin_w(int32 value, int32 vsize, int32 vorigin) {
  return intspan_get_bin(value, vsize, vorigin);
}

EMSCRIPTEN_KEEPALIVE
Span * intspanset_bins_w(const SpanSet * ss, int32 vsize, int32 vorigin, int border_inc, int * count) {
  return intspanset_bins(ss, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_get_bin_w(long long t, const Interval * duration, long long torigin, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  long long _r = timestamptz_get_bin((TimestampTz) t, duration, (TimestampTz) torigin, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Span * tstzspan_bins_w(const Span * s, const Interval * duration, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  Span * _r = tstzspan_bins(s, duration, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Span * tstzspan_get_bin_w(long long t, const Interval * duration, long long torigin, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  Span * _r = tstzspan_get_bin((TimestampTz) t, duration, (TimestampTz) torigin, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Span * tstzspanset_bins_w(const SpanSet * ss, const Interval * duration, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  Span * _r = tstzspanset_bins(ss, duration, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
char * tbox_as_hexwkb_w(const TBox * bbox, uint8 variant, size_t * size_out) {
  return tbox_as_hexwkb(bbox, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * tbox_as_wkb_w(const TBox * bbox, uint8 variant, size_t * size_out) {
  return tbox_as_wkb(bbox, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_from_hexwkb_w(const char * hexwkb) {
  return tbox_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_from_wkb_w(const uint8 * wkb, size_t size) {
  return tbox_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_in_w(const char * str) {
  return tbox_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * tbox_out_w(const TBox * bbox, int maxdd, size_t * size_out) {
  return tbox_out(bbox, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
TBox * float_timestamptz_to_tbox_w(double d, long long t) {
  return float_timestamptz_to_tbox(d, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TBox * float_tstzspan_to_tbox_w(double d, const Span * s) {
  return float_tstzspan_to_tbox(d, s);
}

EMSCRIPTEN_KEEPALIVE
TBox * int_timestamptz_to_tbox_w(int32 i, long long t) {
  return int_timestamptz_to_tbox(i, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TBox * bigint_timestamptz_to_tbox_w(int64 i, long long t) {
  return bigint_timestamptz_to_tbox(i, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TBox * int_tstzspan_to_tbox_w(int32 i, const Span * s) {
  return int_tstzspan_to_tbox(i, s);
}

EMSCRIPTEN_KEEPALIVE
TBox * bigint_tstzspan_to_tbox_w(int64 i, const Span * s) {
  return bigint_tstzspan_to_tbox(i, s);
}

EMSCRIPTEN_KEEPALIVE
TBox * numspan_tstzspan_to_tbox_w(const Span * s, const Span * p) {
  return numspan_tstzspan_to_tbox(s, p);
}

EMSCRIPTEN_KEEPALIVE
TBox * numspan_timestamptz_to_tbox_w(const Span * span, long long t) {
  return numspan_timestamptz_to_tbox(span, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_copy_w(const TBox * bbox) {
  return tbox_copy(bbox);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_make_w(const Span * s, const Span * p) {
  return tbox_make(s, p);
}

EMSCRIPTEN_KEEPALIVE
TBox * float_to_tbox_w(double d) {
  return float_to_tbox(d);
}

EMSCRIPTEN_KEEPALIVE
TBox * int_to_tbox_w(int32 i) {
  return int_to_tbox(i);
}

EMSCRIPTEN_KEEPALIVE
TBox * bigint_to_tbox_w(int64 i) {
  return bigint_to_tbox(i);
}

EMSCRIPTEN_KEEPALIVE
TBox * set_to_tbox_w(const Set * s) {
  return set_to_tbox(s);
}

EMSCRIPTEN_KEEPALIVE
TBox * span_to_tbox_w(const Span * s) {
  return span_to_tbox(s);
}

EMSCRIPTEN_KEEPALIVE
TBox * spanset_to_tbox_w(const SpanSet * ss) {
  return spanset_to_tbox(ss);
}

EMSCRIPTEN_KEEPALIVE
Span * tbox_to_intspan_w(const TBox * bbox) {
  return tbox_to_intspan(bbox);
}

EMSCRIPTEN_KEEPALIVE
Span * tbox_to_bigintspan_w(const TBox * bbox) {
  return tbox_to_bigintspan(bbox);
}

EMSCRIPTEN_KEEPALIVE
Span * tbox_to_floatspan_w(const TBox * bbox) {
  return tbox_to_floatspan(bbox);
}

EMSCRIPTEN_KEEPALIVE
Span * tbox_to_span_w(const TBox * bbox) {
  return tbox_to_span(bbox);
}

EMSCRIPTEN_KEEPALIVE
Span * tbox_to_tstzspan_w(const TBox * bbox) {
  return tbox_to_tstzspan(bbox);
}

EMSCRIPTEN_KEEPALIVE
TBox * timestamptz_to_tbox_w(long long t) {
  return timestamptz_to_tbox((TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
uint32 tbox_hash_w(const TBox * bbox) {
  return tbox_hash(bbox);
}

EMSCRIPTEN_KEEPALIVE
uint64 tbox_hash_extended_w(const TBox * bbox, uint64 seed) {
  return tbox_hash_extended(bbox, seed);
}

EMSCRIPTEN_KEEPALIVE
int tbox_hast_w(const TBox * bbox) {
  return (int) tbox_hast(bbox);
}

EMSCRIPTEN_KEEPALIVE
int tbox_hasx_w(const TBox * bbox) {
  return (int) tbox_hasx(bbox);
}

EMSCRIPTEN_KEEPALIVE
int tbox_tmax_w(const TBox * bbox, long long *_out) {
  TimestampTz r;
  if (!tbox_tmax(bbox, &r)) return 0;
  *_out = (long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tbox_tmax_inc_w(const TBox * bbox, int *_out) {
  bool r;
  if (!tbox_tmax_inc(bbox, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tbox_tmin_w(const TBox * bbox, long long *_out) {
  TimestampTz r;
  if (!tbox_tmin(bbox, &r)) return 0;
  *_out = (long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tbox_tmin_inc_w(const TBox * bbox, int *_out) {
  bool r;
  if (!tbox_tmin_inc(bbox, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tbox_xmax_w(const TBox * bbox, double *_out) {
  double r;
  if (!tbox_xmax(bbox, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tbox_xmax_inc_w(const TBox * bbox, int *_out) {
  bool r;
  if (!tbox_xmax_inc(bbox, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tbox_xmin_w(const TBox * bbox, double *_out) {
  double r;
  if (!tbox_xmin(bbox, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tbox_xmin_inc_w(const TBox * bbox, int *_out) {
  bool r;
  if (!tbox_xmin_inc(bbox, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
double tboxfloat_xmax_w(const TBox * bbox) {
  double r;
  if (!tboxfloat_xmax(bbox, &r)) return 0.0;
  return r;
}

EMSCRIPTEN_KEEPALIVE
double tboxfloat_xmin_w(const TBox * bbox) {
  double r;
  if (!tboxfloat_xmin(bbox, &r)) return 0.0;
  return r;
}

EMSCRIPTEN_KEEPALIVE
int tboxint_xmax_w(const TBox * bbox) {
  int r;
  if (!tboxint_xmax(bbox, &r)) return 0;
  return r;
}

EMSCRIPTEN_KEEPALIVE
long long tboxbigint_xmax_w(const TBox * bbox) {
  int64 r;
  if (!tboxbigint_xmax(bbox, &r)) return 0;
  return (long long) r;
}

EMSCRIPTEN_KEEPALIVE
int tboxint_xmin_w(const TBox * bbox) {
  int r;
  if (!tboxint_xmin(bbox, &r)) return 0;
  return r;
}

EMSCRIPTEN_KEEPALIVE
long long tboxbigint_xmin_w(const TBox * bbox) {
  int64 r;
  if (!tboxbigint_xmin(bbox, &r)) return 0;
  return (long long) r;
}

EMSCRIPTEN_KEEPALIVE
TBox * tfloatbox_expand_w(const TBox * bbox, double d) {
  return tfloatbox_expand(bbox, d);
}

EMSCRIPTEN_KEEPALIVE
TBox * tintbox_expand_w(const TBox * bbox, int i) {
  return tintbox_expand(bbox, i);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_expand_time_w(const TBox * bbox, const Interval * interv) {
  return tbox_expand_time(bbox, interv);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_round_w(const TBox * bbox, int maxdd) {
  return tbox_round(bbox, maxdd);
}

EMSCRIPTEN_KEEPALIVE
TBox * tfloatbox_scale_value_w(const TBox * bbox, double width) {
  return tfloatbox_scale_value(bbox, width);
}

EMSCRIPTEN_KEEPALIVE
TBox * tfloatbox_shift_scale_value_w(const TBox * bbox, double shift, double width) {
  return tfloatbox_shift_scale_value(bbox, shift, width);
}

EMSCRIPTEN_KEEPALIVE
TBox * tfloatbox_shift_value_w(const TBox * bbox, double shift) {
  return tfloatbox_shift_value(bbox, shift);
}

EMSCRIPTEN_KEEPALIVE
TBox * tintbox_scale_value_w(const TBox * bbox, int width) {
  return tintbox_scale_value(bbox, width);
}

EMSCRIPTEN_KEEPALIVE
TBox * tintbox_shift_scale_value_w(const TBox * bbox, int shift, int width) {
  return tintbox_shift_scale_value(bbox, shift, width);
}

EMSCRIPTEN_KEEPALIVE
TBox * tintbox_shift_value_w(const TBox * bbox, int shift) {
  return tintbox_shift_value(bbox, shift);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_scale_time_w(const TBox * bbox, const Interval * duration) {
  return tbox_scale_time(bbox, duration);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_shift_scale_time_w(const TBox * bbox, const Interval * shift, const Interval * duration) {
  return tbox_shift_scale_time(bbox, shift, duration);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_shift_time_w(const TBox * bbox, const Interval * shift) {
  return tbox_shift_time(bbox, shift);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbigintbox_expand_w(const TBox * bbox, int64 i) {
  return tbigintbox_expand(bbox, i);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbigintbox_scale_value_w(const TBox * bbox, int64 width) {
  return tbigintbox_scale_value(bbox, width);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbigintbox_shift_scale_value_w(const TBox * bbox, int64 shift, int64 width) {
  return tbigintbox_shift_scale_value(bbox, shift, width);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbigintbox_shift_value_w(const TBox * bbox, int64 shift) {
  return tbigintbox_shift_value(bbox, shift);
}

EMSCRIPTEN_KEEPALIVE
TBox * union_tbox_tbox_w(const TBox * box1, const TBox * box2, int strict) {
  return union_tbox_tbox(box1, box2, (bool) strict);
}

EMSCRIPTEN_KEEPALIVE
TBox * intersection_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return intersection_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return (int) adjacent_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int contained_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return (int) contained_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int contains_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return (int) contains_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return (int) overlaps_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int same_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return (int) same_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int after_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return (int) after_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int before_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return (int) before_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int left_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return (int) left_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return (int) overafter_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return (int) overbefore_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overleft_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return (int) overleft_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overright_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return (int) overright_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int right_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return (int) right_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_numspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) adjacent_numspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tbox_numspan_w(const TBox * bbox, const Span * s) {
  return (int) adjacent_tbox_numspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tbox_tstzspan_w(const TBox * bbox, const Span * s) {
  return (int) adjacent_tbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tstzspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) adjacent_tstzspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contained_numspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) contained_numspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contained_tbox_numspan_w(const TBox * bbox, const Span * s) {
  return (int) contained_tbox_numspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_tbox_tstzspan_w(const TBox * bbox, const Span * s) {
  return (int) contained_tbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_tstzspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) contained_tstzspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contains_numspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) contains_numspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contains_tbox_numspan_w(const TBox * bbox, const Span * s) {
  return (int) contains_tbox_numspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_tbox_tstzspan_w(const TBox * bbox, const Span * s) {
  return (int) contains_tbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_tstzspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) contains_tstzspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_numspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) overlaps_numspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tbox_numspan_w(const TBox * bbox, const Span * s) {
  return (int) overlaps_tbox_numspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tbox_tstzspan_w(const TBox * bbox, const Span * s) {
  return (int) overlaps_tbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tstzspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) overlaps_tstzspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int same_numspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) same_numspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int same_tbox_numspan_w(const TBox * bbox, const Span * s) {
  return (int) same_tbox_numspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int same_tbox_tstzspan_w(const TBox * bbox, const Span * s) {
  return (int) same_tbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int same_tstzspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) same_tstzspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int after_tbox_tstzspan_w(const TBox * bbox, const Span * s) {
  return (int) after_tbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int after_tstzspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) after_tstzspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int before_tbox_tstzspan_w(const TBox * bbox, const Span * s) {
  return (int) before_tbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int before_tstzspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) before_tstzspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int left_numspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) left_numspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int left_tbox_numspan_w(const TBox * bbox, const Span * s) {
  return (int) left_tbox_numspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tbox_tstzspan_w(const TBox * bbox, const Span * s) {
  return (int) overafter_tbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tstzspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) overafter_tstzspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tbox_tstzspan_w(const TBox * bbox, const Span * s) {
  return (int) overbefore_tbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tstzspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) overbefore_tstzspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overleft_numspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) overleft_numspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overleft_tbox_numspan_w(const TBox * bbox, const Span * s) {
  return (int) overleft_tbox_numspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int overright_numspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) overright_numspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overright_tbox_numspan_w(const TBox * bbox, const Span * s) {
  return (int) overright_tbox_numspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int right_numspan_tbox_w(const Span * s, const TBox * bbox) {
  return (int) right_numspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int right_tbox_numspan_w(const TBox * bbox, const Span * s) {
  return (int) right_tbox_numspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tbox_tstzspanset_w(const TBox * bbox, const SpanSet * ss) {
  return (int) adjacent_tbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tstzspanset_tbox_w(const SpanSet * ss, const TBox * bbox) {
  return (int) adjacent_tstzspanset_tbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contained_tbox_tstzspanset_w(const TBox * bbox, const SpanSet * ss) {
  return (int) contained_tbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int contained_tstzspanset_tbox_w(const SpanSet * ss, const TBox * bbox) {
  return (int) contained_tstzspanset_tbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contains_tbox_tstzspanset_w(const TBox * bbox, const SpanSet * ss) {
  return (int) contains_tbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int contains_tstzspanset_tbox_w(const SpanSet * ss, const TBox * bbox) {
  return (int) contains_tstzspanset_tbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tbox_tstzspanset_w(const TBox * bbox, const SpanSet * ss) {
  return (int) overlaps_tbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tstzspanset_tbox_w(const SpanSet * ss, const TBox * bbox) {
  return (int) overlaps_tstzspanset_tbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int same_tbox_tstzspanset_w(const TBox * bbox, const SpanSet * ss) {
  return (int) same_tbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int same_tstzspanset_tbox_w(const SpanSet * ss, const TBox * bbox) {
  return (int) same_tstzspanset_tbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int after_tbox_tstzspanset_w(const TBox * bbox, const SpanSet * ss) {
  return (int) after_tbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int after_tstzspanset_tbox_w(const SpanSet * ss, const TBox * bbox) {
  return (int) after_tstzspanset_tbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int before_tbox_tstzspanset_w(const TBox * bbox, const SpanSet * ss) {
  return (int) before_tbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int before_tstzspanset_tbox_w(const SpanSet * ss, const TBox * bbox) {
  return (int) before_tstzspanset_tbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tbox_tstzspanset_w(const TBox * bbox, const SpanSet * ss) {
  return (int) overafter_tbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tstzspanset_tbox_w(const SpanSet * ss, const TBox * bbox) {
  return (int) overafter_tstzspanset_tbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tbox_tstzspanset_w(const TBox * bbox, const SpanSet * ss) {
  return (int) overbefore_tbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tstzspanset_tbox_w(const SpanSet * ss, const TBox * bbox) {
  return (int) overbefore_tstzspanset_tbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int tbox_cmp_w(const TBox * box1, const TBox * box2) {
  return tbox_cmp(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int tbox_eq_w(const TBox * box1, const TBox * box2) {
  return (int) tbox_eq(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int tbox_ge_w(const TBox * box1, const TBox * box2) {
  return (int) tbox_ge(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int tbox_gt_w(const TBox * box1, const TBox * box2) {
  return (int) tbox_gt(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int tbox_le_w(const TBox * box1, const TBox * box2) {
  return (int) tbox_le(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int tbox_lt_w(const TBox * box1, const TBox * box2) {
  return (int) tbox_lt(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int tbox_ne_w(const TBox * box1, const TBox * box2) {
  return (int) tbox_ne(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
uint8 * tbox_sortkey_w(const TBox * bbox, size_t * size) {
  return tbox_sortkey(bbox, size);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbool_from_mfjson_w(const char * str) {
  return tbool_from_mfjson(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbool_in_w(const char * str) {
  return tbool_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * temporal_as_hexwkb_w(const Temporal * temp, uint8 variant, size_t * size_out) {
  return temporal_as_hexwkb(temp, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * temporal_as_mfjson_w(const Temporal * temp, int option, int flags, int maxdd, const char * srs, size_t * size_out) {
  return temporal_as_mfjson(temp, option, flags, maxdd, srs, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * temporal_as_wkb_w(const Temporal * temp, uint8 variant, size_t * size_out) {
  return temporal_as_wkb(temp, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 wkb_variant_from_endian_w(const char * endian) {
  return wkb_variant_from_endian(endian);
}

EMSCRIPTEN_KEEPALIVE
const char * interptype_name_w(interpType interp) {
  return interptype_name(interp);
}

EMSCRIPTEN_KEEPALIVE
interpType interptype_from_string_w(const char * str) {
  return interptype_from_string(str);
}

EMSCRIPTEN_KEEPALIVE
const char * tempsubtype_name_w(tempSubtype subtype) {
  return tempsubtype_name(subtype);
}

EMSCRIPTEN_KEEPALIVE
tempSubtype tempsubtype_from_string_w(const char * str) {
  return tempsubtype_from_string(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_from_hexwkb_w(const char * hexwkb) {
  return temporal_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_from_wkb_w(const uint8 * wkb, size_t size) {
  return temporal_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
char * temporal_out_w(const Temporal * temp, int maxdd, size_t * size_out) {
  return temporal_out(temp, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char ** temparr_out_w(const Temporal ** temparr, int count, int maxdd) {
  return temparr_out(temparr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_from_mfjson_w(const char * str) {
  return tfloat_from_mfjson(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_in_w(const char * str) {
  return tfloat_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tint_from_mfjson_w(const char * str) {
  return tint_from_mfjson(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbigint_from_mfjson_w(const char * str) {
  return tbigint_from_mfjson(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tint_in_w(const char * str) {
  return tint_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbigint_in_w(const char * str) {
  return tbigint_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttext_from_mfjson_w(const char * str) {
  return ttext_from_mfjson(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttext_in_w(const char * str) {
  return ttext_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbool_from_base_temp_w(int b, const Temporal * temp) {
  return tbool_from_base_temp((bool) b, temp);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tboolinst_make_w(int b, long long t) {
  return tboolinst_make((bool) b, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tboolseq_from_base_tstzset_w(int b, const Set * s) {
  return tboolseq_from_base_tstzset((bool) b, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tboolseq_from_base_tstzspan_w(int b, const Span * s) {
  return tboolseq_from_base_tstzspan((bool) b, s);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tboolseqset_from_base_tstzspanset_w(int b, const SpanSet * ss) {
  return tboolseqset_from_base_tstzspanset((bool) b, ss);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_copy_w(const Temporal * temp) {
  return temporal_copy(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_from_base_temp_w(double d, const Temporal * temp) {
  return tfloat_from_base_temp(d, temp);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tfloatinst_make_w(double d, long long t) {
  return tfloatinst_make(d, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tfloatseq_from_base_tstzset_w(double d, const Set * s) {
  return tfloatseq_from_base_tstzset(d, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tfloatseq_from_base_tstzspan_w(double d, const Span * s, interpType interp) {
  return tfloatseq_from_base_tstzspan(d, s, interp);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tfloatseqset_from_base_tstzspanset_w(double d, const SpanSet * ss, interpType interp) {
  return tfloatseqset_from_base_tstzspanset(d, ss, interp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tint_from_base_temp_w(int32 i, const Temporal * temp) {
  return tint_from_base_temp(i, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbigint_from_base_temp_w(int64 i, const Temporal * temp) {
  return tbigint_from_base_temp(i, temp);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tintinst_make_w(int i, long long t) {
  return tintinst_make(i, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tbigintinst_make_w(int64 i, long long t) {
  return tbigintinst_make(i, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tintseq_from_base_tstzset_w(int i, const Set * s) {
  return tintseq_from_base_tstzset(i, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tbigintseq_from_base_tstzset_w(int64 i, const Set * s) {
  return tbigintseq_from_base_tstzset(i, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tintseq_from_base_tstzspan_w(int i, const Span * s) {
  return tintseq_from_base_tstzspan(i, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tbigintseq_from_base_tstzspan_w(int64 i, const Span * s) {
  return tbigintseq_from_base_tstzspan(i, s);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tintseqset_from_base_tstzspanset_w(int i, const SpanSet * ss) {
  return tintseqset_from_base_tstzspanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tbigintseqset_from_base_tstzspanset_w(int64 i, const SpanSet * ss) {
  return tbigintseqset_from_base_tstzspanset(i, ss);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tsequence_make_w(TInstant ** instants, int count, int lower_inc, int upper_inc, interpType interp, int normalize) {
  return tsequence_make(instants, count, (bool) lower_inc, (bool) upper_inc, interp, (bool) normalize);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tsequenceset_make_w(TSequence ** sequences, int count, int normalize) {
  return tsequenceset_make(sequences, count, (bool) normalize);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tsequenceset_make_gaps_w(TInstant ** instants, int count, interpType interp, const Interval * maxt, double maxdist) {
  return tsequenceset_make_gaps(instants, count, interp, maxt, maxdist);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttext_from_base_temp_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = ttext_from_base_temp(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TInstant * ttextinst_make_w(const char * txt, long long t) {
  text *_txt_txt = cstring_to_text(txt);
  TInstant * _r = ttextinst_make(_txt_txt, (TimestampTz) t);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TSequence * ttextseq_from_base_tstzset_w(const char * txt, const Set * s) {
  text *_txt_txt = cstring_to_text(txt);
  TSequence * _r = ttextseq_from_base_tstzset(_txt_txt, s);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TSequence * ttextseq_from_base_tstzspan_w(const char * txt, const Span * s) {
  text *_txt_txt = cstring_to_text(txt);
  TSequence * _r = ttextseq_from_base_tstzspan(_txt_txt, s);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * ttextseqset_from_base_tstzspanset_w(const char * txt, const SpanSet * ss) {
  text *_txt_txt = cstring_to_text(txt);
  TSequenceSet * _r = ttextseqset_from_base_tstzspanset(_txt_txt, ss);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbool_to_tint_w(const Temporal * temp) {
  return tbool_to_tint(temp);
}

EMSCRIPTEN_KEEPALIVE
Span * temporal_to_tstzspan_w(const Temporal * temp) {
  return temporal_to_tstzspan(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_to_tint_w(const Temporal * temp) {
  return tfloat_to_tint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_to_tbigint_w(const Temporal * temp) {
  return tfloat_to_tbigint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tint_to_tfloat_w(const Temporal * temp) {
  return tint_to_tfloat(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tint_to_tbigint_w(const Temporal * temp) {
  return tint_to_tbigint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbigint_to_tint_w(const Temporal * temp) {
  return tbigint_to_tint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbigint_to_tfloat_w(const Temporal * temp) {
  return tbigint_to_tfloat(temp);
}

EMSCRIPTEN_KEEPALIVE
Span * tnumber_to_span_w(const Temporal * temp) {
  return tnumber_to_span(temp);
}

EMSCRIPTEN_KEEPALIVE
TBox * tnumber_to_tbox_w(const Temporal * temp) {
  return tnumber_to_tbox(temp);
}

EMSCRIPTEN_KEEPALIVE
int tbool_end_value_w(const Temporal * temp) {
  return (int) tbool_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tbool_start_value_w(const Temporal * temp) {
  return (int) tbool_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tbool_value_w(const Temporal * temp) {
  return (int) tbool_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tbool_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, int *_out) {
  bool r;
  if (!tbool_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tbool_value_n_w(const Temporal * temp, int n, int *_out) {
  bool r;
  if (!tbool_value_n(temp, n, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
bool * tbool_values_w(const Temporal * temp, int * count) {
  return tbool_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** tbool_unnest_w(const Temporal * temp, bool ** values, int * count) {
  return tbool_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
Interval * temporal_duration_w(const Temporal * temp, int boundspan) {
  return temporal_duration(temp, (bool) boundspan);
}

EMSCRIPTEN_KEEPALIVE
TInstant * temporal_end_instant_w(const Temporal * temp) {
  return temporal_end_instant(temp);
}

EMSCRIPTEN_KEEPALIVE
TSequence * temporal_end_sequence_w(const Temporal * temp) {
  return temporal_end_sequence(temp);
}

EMSCRIPTEN_KEEPALIVE
long long temporal_end_timestamptz_w(const Temporal * temp) {
  return temporal_end_timestamptz(temp);
}

EMSCRIPTEN_KEEPALIVE
uint32 temporal_hash_w(const Temporal * temp) {
  return temporal_hash(temp);
}

EMSCRIPTEN_KEEPALIVE
uint64 temporal_hash_extended_w(const Temporal * temp, uint64 seed) {
  return temporal_hash_extended(temp, seed);
}

EMSCRIPTEN_KEEPALIVE
TInstant * temporal_instant_n_w(const Temporal * temp, int n) {
  return temporal_instant_n(temp, n);
}

EMSCRIPTEN_KEEPALIVE
TInstant ** temporal_instants_w(const Temporal * temp, int * count) {
  return temporal_instants(temp, count);
}

EMSCRIPTEN_KEEPALIVE
const char * temporal_interp_w(const Temporal * temp) {
  return temporal_interp(temp);
}

EMSCRIPTEN_KEEPALIVE
int temporal_lower_inc_w(const Temporal * temp) {
  return (int) temporal_lower_inc(temp);
}

EMSCRIPTEN_KEEPALIVE
TInstant * temporal_max_instant_w(const Temporal * temp) {
  return temporal_max_instant(temp);
}

EMSCRIPTEN_KEEPALIVE
int temporal_mem_size_w(const Temporal * temp) {
  return temporal_mem_size(temp);
}

EMSCRIPTEN_KEEPALIVE
TInstant * temporal_min_instant_w(const Temporal * temp) {
  return temporal_min_instant(temp);
}

EMSCRIPTEN_KEEPALIVE
int temporal_num_instants_w(const Temporal * temp) {
  return temporal_num_instants(temp);
}

EMSCRIPTEN_KEEPALIVE
int temporal_num_sequences_w(const Temporal * temp) {
  return temporal_num_sequences(temp);
}

EMSCRIPTEN_KEEPALIVE
int temporal_num_timestamps_w(const Temporal * temp) {
  return temporal_num_timestamps(temp);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * temporal_segment_max_duration_w(const Temporal * temp, const Interval * duration, int strict) {
  return temporal_segment_max_duration(temp, duration, (bool) strict);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * temporal_segment_min_duration_w(const Temporal * temp, const Interval * duration, int strict) {
  return temporal_segment_min_duration(temp, duration, (bool) strict);
}

EMSCRIPTEN_KEEPALIVE
TSequence ** temporal_segments_w(const Temporal * temp, int * count) {
  return temporal_segments(temp, count);
}

EMSCRIPTEN_KEEPALIVE
TSequence * temporal_sequence_n_w(const Temporal * temp, int i) {
  return temporal_sequence_n(temp, i);
}

EMSCRIPTEN_KEEPALIVE
TSequence ** temporal_sequences_w(const Temporal * temp, int * count) {
  return temporal_sequences(temp, count);
}

EMSCRIPTEN_KEEPALIVE
TInstant * temporal_start_instant_w(const Temporal * temp) {
  return temporal_start_instant(temp);
}

EMSCRIPTEN_KEEPALIVE
TSequence * temporal_start_sequence_w(const Temporal * temp) {
  return temporal_start_sequence(temp);
}

EMSCRIPTEN_KEEPALIVE
long long temporal_start_timestamptz_w(const Temporal * temp) {
  return temporal_start_timestamptz(temp);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * temporal_stops_w(const Temporal * temp, double maxdist, const Interval * minduration) {
  return temporal_stops(temp, maxdist, minduration);
}

EMSCRIPTEN_KEEPALIVE
const char * temporal_subtype_w(const Temporal * temp) {
  return temporal_subtype(temp);
}

EMSCRIPTEN_KEEPALIVE
const char * temporal_basetype_name_w(const Temporal * temp) {
  return temporal_basetype_name(temp);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * temporal_time_w(const Temporal * temp) {
  return temporal_time(temp);
}

EMSCRIPTEN_KEEPALIVE
TimestampTz * temporal_timestamps_w(const Temporal * temp, int * count) {
  return temporal_timestamps(temp, count);
}

EMSCRIPTEN_KEEPALIVE
int temporal_timestamptz_n_w(const Temporal * temp, int n, long long *_out) {
  TimestampTz r;
  if (!temporal_timestamptz_n(temp, n, &r)) return 0;
  *_out = (long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int temporal_upper_inc_w(const Temporal * temp) {
  return (int) temporal_upper_inc(temp);
}

EMSCRIPTEN_KEEPALIVE
Set * temporal_valueset_w(const Temporal * temp) {
  return temporal_valueset(temp);
}

EMSCRIPTEN_KEEPALIVE
double tfloat_end_value_w(const Temporal * temp) {
  return tfloat_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
double tfloat_min_value_w(const Temporal * temp) {
  return tfloat_min_value(temp);
}

EMSCRIPTEN_KEEPALIVE
double tfloat_max_value_w(const Temporal * temp) {
  return tfloat_max_value(temp);
}

EMSCRIPTEN_KEEPALIVE
double tfloat_start_value_w(const Temporal * temp) {
  return tfloat_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
double tfloat_value_w(const Temporal * temp) {
  return tfloat_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tfloat_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, double *_out) {
  double r;
  if (!tfloat_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tfloat_value_n_w(const Temporal * temp, int n, double *_out) {
  double r;
  if (!tfloat_value_n(temp, n, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
double * tfloat_values_w(const Temporal * temp, int * count) {
  return tfloat_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** tfloat_unnest_w(const Temporal * temp, double ** values, int * count) {
  return tfloat_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
long long tinstant_timestamptz_w(const TInstant * inst) {
  return tinstant_timestamptz(inst);
}

EMSCRIPTEN_KEEPALIVE
int32 tint_end_value_w(const Temporal * temp) {
  return tint_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int64 tbigint_end_value_w(const Temporal * temp) {
  return tbigint_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int32 tint_max_value_w(const Temporal * temp) {
  return tint_max_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int64 tbigint_max_value_w(const Temporal * temp) {
  return tbigint_max_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int32 tint_min_value_w(const Temporal * temp) {
  return tint_min_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int64 tbigint_min_value_w(const Temporal * temp) {
  return tbigint_min_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int32 tint_start_value_w(const Temporal * temp) {
  return tint_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int64 tbigint_start_value_w(const Temporal * temp) {
  return tbigint_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int32 tint_value_w(const Temporal * temp) {
  return tint_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int64 tbigint_value_w(const Temporal * temp) {
  return tbigint_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tbigint_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, long long *_out) {
  int64 r;
  if (!tbigint_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = (long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tint_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, int *_out) {
  int32 r;
  if (!tint_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tint_value_n_w(const Temporal * temp, int n, int *_out) {
  int32 r;
  if (!tint_value_n(temp, n, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tbigint_value_n_w(const Temporal * temp, int n, long long *_out) {
  int64 r;
  if (!tbigint_value_n(temp, n, &r)) return 0;
  *_out = (long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int32 * tint_values_w(const Temporal * temp, int * count) {
  return tint_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** tint_unnest_w(const Temporal * temp, int32 ** values, int * count) {
  return tint_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
int64 * tbigint_values_w(const Temporal * temp, int * count) {
  return tbigint_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** tbigint_unnest_w(const Temporal * temp, int64 ** values, int * count) {
  return tbigint_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
double tnumber_avg_value_w(const Temporal * temp) {
  return tnumber_avg_value(temp);
}

EMSCRIPTEN_KEEPALIVE
double tnumber_integral_w(const Temporal * temp) {
  return tnumber_integral(temp);
}

EMSCRIPTEN_KEEPALIVE
double tnumber_twavg_w(const Temporal * temp) {
  return tnumber_twavg(temp);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * tnumber_valuespans_w(const Temporal * temp) {
  return tnumber_valuespans(temp);
}

EMSCRIPTEN_KEEPALIVE
char * ttext_end_value_w(const Temporal * temp) {
  text *_t = ttext_end_value(temp);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * ttext_max_value_w(const Temporal * temp) {
  text *_t = ttext_max_value(temp);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * ttext_min_value_w(const Temporal * temp) {
  text *_t = ttext_min_value(temp);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * ttext_start_value_w(const Temporal * temp) {
  text *_t = ttext_start_value(temp);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * ttext_value_w(const Temporal * temp) {
  text *_t = ttext_value(temp);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
int ttext_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, char * *_out) {
  text * r;
  if (!ttext_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = text_to_cstring(r);
  free(r);
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int ttext_value_n_w(const Temporal * temp, int n, char * *_out) {
  text * r;
  if (!ttext_value_n(temp, n, &r)) return 0;
  *_out = text_to_cstring(r);
  free(r);
  return 1;
}

EMSCRIPTEN_KEEPALIVE
text ** ttext_values_w(const Temporal * temp, int * count) {
  return ttext_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** ttext_unnest_w(const Temporal * temp, text *** values, int * count) {
  return ttext_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
double float_degrees_w(double value, int normalize) {
  return float_degrees(value, (bool) normalize);
}

EMSCRIPTEN_KEEPALIVE
double float_round_w(double d, int maxdd) {
  return float_round(d, maxdd);
}

EMSCRIPTEN_KEEPALIVE
Temporal ** temparr_round_w(const Temporal ** temparr, int count, int maxdd) {
  return temparr_round(temparr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_occurrence_w(const Temporal * temp, long long reference, long long origin) {
  return temporal_occurrence(temp, (TimestampTz) reference, (TimestampTz) origin);
}

EMSCRIPTEN_KEEPALIVE
Set * temporal_occurrence_origins_w(const Temporal * temp, long long reference, const Set * origins, const Span * s) {
  return temporal_occurrence_origins(temp, (TimestampTz) reference, origins, s);
}

EMSCRIPTEN_KEEPALIVE
Temporal ** temporal_occurrences_w(const Temporal * temp, long long reference, const Set * origins, const Span * s, TimestampTz ** occ_origins, int * count) {
  return temporal_occurrences(temp, (TimestampTz) reference, origins, s, occ_origins, count);
}

EMSCRIPTEN_KEEPALIVE
double temporal_occurrences_rows_w(double origins, double origins_length, double duration, const Span * s) {
  return temporal_occurrences_rows(origins, origins_length, duration, s);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_round_w(const Temporal * temp, int maxdd) {
  return temporal_round(temp, maxdd);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_scale_time_w(const Temporal * temp, const Interval * duration) {
  return temporal_scale_time(temp, duration);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_set_interp_w(const Temporal * temp, interpType interp) {
  return temporal_set_interp(temp, interp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_shift_scale_time_w(const Temporal * temp, const Interval * shift, const Interval * duration) {
  return temporal_shift_scale_time(temp, shift, duration);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_shift_time_w(const Temporal * temp, const Interval * shift) {
  return temporal_shift_time(temp, shift);
}

EMSCRIPTEN_KEEPALIVE
TInstant * temporal_as_tinstant_w(const Temporal * temp) {
  return temporal_as_tinstant(temp);
}

EMSCRIPTEN_KEEPALIVE
TSequence * temporal_as_tsequence_w(const Temporal * temp, interpType interp) {
  return temporal_as_tsequence(temp, interp);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * temporal_as_tsequenceset_w(const Temporal * temp, interpType interp) {
  return temporal_as_tsequenceset(temp, interp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_ceil_w(const Temporal * temp) {
  return tfloat_ceil(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_degrees_w(const Temporal * temp, int normalize) {
  return tfloat_degrees(temp, (bool) normalize);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_floor_w(const Temporal * temp) {
  return tfloat_floor(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_radians_w(const Temporal * temp) {
  return tfloat_radians(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_scale_value_w(const Temporal * temp, double width) {
  return tfloat_scale_value(temp, width);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_shift_scale_value_w(const Temporal * temp, double shift, double width) {
  return tfloat_shift_scale_value(temp, shift, width);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_shift_value_w(const Temporal * temp, double shift) {
  return tfloat_shift_value(temp, shift);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tint_scale_value_w(const Temporal * temp, int32 width) {
  return tint_scale_value(temp, width);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbigint_scale_value_w(const Temporal * temp, int64 width) {
  return tbigint_scale_value(temp, width);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tint_shift_scale_value_w(const Temporal * temp, int32 shift, int32 width) {
  return tint_shift_scale_value(temp, shift, width);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbigint_shift_scale_value_w(const Temporal * temp, int64 shift, int64 width) {
  return tbigint_shift_scale_value(temp, shift, width);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tint_shift_value_w(const Temporal * temp, int32 shift) {
  return tint_shift_value(temp, shift);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbigint_shift_value_w(const Temporal * temp, int64 shift) {
  return tbigint_shift_value(temp, shift);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_append_tinstant_w(Temporal * temp, const TInstant * inst, interpType interp, double maxdist, const Interval * maxt, int expand) {
  return temporal_append_tinstant(temp, inst, interp, maxdist, maxt, (bool) expand);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_append_tsequence_w(Temporal * temp, const TSequence * seq, int expand) {
  return temporal_append_tsequence(temp, seq, (bool) expand);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_delete_timestamptz_w(const Temporal * temp, long long t, int connect) {
  return temporal_delete_timestamptz(temp, (TimestampTz) t, (bool) connect);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_delete_tstzset_w(const Temporal * temp, const Set * s, int connect) {
  return temporal_delete_tstzset(temp, s, (bool) connect);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_delete_tstzspan_w(const Temporal * temp, const Span * s, int connect) {
  return temporal_delete_tstzspan(temp, s, (bool) connect);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_delete_tstzspanset_w(const Temporal * temp, const SpanSet * ss, int connect) {
  return temporal_delete_tstzspanset(temp, ss, (bool) connect);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_insert_w(const Temporal * temp1, const Temporal * temp2, int connect) {
  return temporal_insert(temp1, temp2, (bool) connect);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_merge_w(const Temporal * temp1, const Temporal * temp2) {
  return temporal_merge(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_merge_array_w(Temporal ** temparr, int count) {
  return temporal_merge_array(temparr, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_update_w(const Temporal * temp1, const Temporal * temp2, int connect) {
  return temporal_update(temp1, temp2, (bool) connect);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbigint_at_value_w(const Temporal * temp, int64 i) {
  return tbigint_at_value(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbigint_minus_value_w(const Temporal * temp, int64 i) {
  return tbigint_minus_value(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbool_at_value_w(const Temporal * temp, int b) {
  return tbool_at_value(temp, (bool) b);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbool_minus_value_w(const Temporal * temp, int b) {
  return tbool_minus_value(temp, (bool) b);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_after_timestamptz_w(const Temporal * temp, long long t, int strict) {
  return temporal_after_timestamptz(temp, (TimestampTz) t, (bool) strict);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_at_max_w(const Temporal * temp) {
  return temporal_at_max(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_at_min_w(const Temporal * temp) {
  return temporal_at_min(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_at_timestamptz_w(const Temporal * temp, long long t) {
  return temporal_at_timestamptz(temp, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_at_tstzset_w(const Temporal * temp, const Set * s) {
  return temporal_at_tstzset(temp, s);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_at_tstzspan_w(const Temporal * temp, const Span * s) {
  return temporal_at_tstzspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_at_tstzspanset_w(const Temporal * temp, const SpanSet * ss) {
  return temporal_at_tstzspanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_at_values_w(const Temporal * temp, const Set * set) {
  return temporal_at_values(temp, set);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_before_timestamptz_w(const Temporal * temp, long long t, int strict) {
  return temporal_before_timestamptz(temp, (TimestampTz) t, (bool) strict);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_minus_max_w(const Temporal * temp) {
  return temporal_minus_max(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_minus_min_w(const Temporal * temp) {
  return temporal_minus_min(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_minus_timestamptz_w(const Temporal * temp, long long t) {
  return temporal_minus_timestamptz(temp, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_minus_tstzset_w(const Temporal * temp, const Set * s) {
  return temporal_minus_tstzset(temp, s);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_minus_tstzspan_w(const Temporal * temp, const Span * s) {
  return temporal_minus_tstzspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_minus_tstzspanset_w(const Temporal * temp, const SpanSet * ss) {
  return temporal_minus_tstzspanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_minus_values_w(const Temporal * temp, const Set * set) {
  return temporal_minus_values(temp, set);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_at_value_w(const Temporal * temp, double d) {
  return tfloat_at_value(temp, d);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_minus_value_w(const Temporal * temp, double d) {
  return tfloat_minus_value(temp, d);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tint_at_value_w(const Temporal * temp, int32 i) {
  return tint_at_value(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tint_minus_value_w(const Temporal * temp, int32 i) {
  return tint_minus_value(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnumber_at_span_w(const Temporal * temp, const Span * span) {
  return tnumber_at_span(temp, span);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnumber_at_spanset_w(const Temporal * temp, const SpanSet * ss) {
  return tnumber_at_spanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnumber_at_tbox_w(const Temporal * temp, const TBox * bbox) {
  return tnumber_at_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnumber_minus_span_w(const Temporal * temp, const Span * span) {
  return tnumber_minus_span(temp, span);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnumber_minus_spanset_w(const Temporal * temp, const SpanSet * ss) {
  return tnumber_minus_spanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnumber_minus_tbox_w(const Temporal * temp, const TBox * bbox) {
  return tnumber_minus_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttext_at_value_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = ttext_at_value(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttext_minus_value_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = ttext_minus_value(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int temporal_cmp_w(const Temporal * temp1, const Temporal * temp2) {
  return temporal_cmp(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int temporal_eq_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) temporal_eq(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int temporal_ge_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) temporal_ge(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int temporal_gt_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) temporal_gt(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int temporal_le_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) temporal_le(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int temporal_lt_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) temporal_lt(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int temporal_ne_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) temporal_ne(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
uint8 * temporal_sortkey_w(const Temporal * temp, size_t * size) {
  return temporal_sortkey(temp, size);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_bool_tbool_w(int b, const Temporal * temp) {
  return always_eq_bool_tbool((bool) b, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_float_tfloat_w(double d, const Temporal * temp) {
  return always_eq_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_int_tint_w(int32 i, const Temporal * temp) {
  return always_eq_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tbool_bool_w(const Temporal * temp, int b) {
  return always_eq_tbool_bool(temp, (bool) b);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return always_eq_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = always_eq_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tfloat_float_w(const Temporal * temp, double d) {
  return always_eq_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tint_int_w(const Temporal * temp, int32 i) {
  return always_eq_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return always_eq_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return always_eq_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = always_eq_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int always_ge_float_tfloat_w(double d, const Temporal * temp) {
  return always_ge_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ge_int_tint_w(int32 i, const Temporal * temp) {
  return always_ge_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ge_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ge_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ge_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = always_ge_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int always_ge_tfloat_float_w(const Temporal * temp, double d) {
  return always_ge_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
int always_ge_tint_int_w(const Temporal * temp, int32 i) {
  return always_ge_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int always_ge_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return always_ge_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ge_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return always_ge_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int always_ge_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = always_ge_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int always_gt_float_tfloat_w(double d, const Temporal * temp) {
  return always_gt_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_gt_int_tint_w(int32 i, const Temporal * temp) {
  return always_gt_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_gt_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return always_gt_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_gt_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = always_gt_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int always_gt_tfloat_float_w(const Temporal * temp, double d) {
  return always_gt_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
int always_gt_tint_int_w(const Temporal * temp, int32 i) {
  return always_gt_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int always_gt_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return always_gt_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_gt_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return always_gt_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int always_gt_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = always_gt_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int always_le_float_tfloat_w(double d, const Temporal * temp) {
  return always_le_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_le_int_tint_w(int32 i, const Temporal * temp) {
  return always_le_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_le_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return always_le_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_le_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = always_le_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int always_le_tfloat_float_w(const Temporal * temp, double d) {
  return always_le_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
int always_le_tint_int_w(const Temporal * temp, int32 i) {
  return always_le_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int always_le_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return always_le_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_le_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return always_le_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int always_le_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = always_le_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int always_lt_float_tfloat_w(double d, const Temporal * temp) {
  return always_lt_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_lt_int_tint_w(int32 i, const Temporal * temp) {
  return always_lt_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_lt_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return always_lt_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_lt_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = always_lt_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int always_lt_tfloat_float_w(const Temporal * temp, double d) {
  return always_lt_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
int always_lt_tint_int_w(const Temporal * temp, int32 i) {
  return always_lt_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int always_lt_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return always_lt_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_lt_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return always_lt_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int always_lt_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = always_lt_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int always_ne_bool_tbool_w(int b, const Temporal * temp) {
  return always_ne_bool_tbool((bool) b, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_float_tfloat_w(double d, const Temporal * temp) {
  return always_ne_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_int_tint_w(int32 i, const Temporal * temp) {
  return always_ne_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tbool_bool_w(const Temporal * temp, int b) {
  return always_ne_tbool_bool(temp, (bool) b);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ne_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = always_ne_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tfloat_float_w(const Temporal * temp, double d) {
  return always_ne_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tint_int_w(const Temporal * temp, int32 i) {
  return always_ne_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return always_ne_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return always_ne_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = always_ne_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return always_overlaps_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return always_overlaps_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_temporal_tstzspan_w(const Temporal * temp, const Span * s) {
  return always_overlaps_temporal_tstzspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_temporal_tstzspanset_w(const Temporal * temp, const SpanSet * ss) {
  return always_overlaps_temporal_tstzspanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return always_overlaps_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tstzspan_temporal_w(const Span * s, const Temporal * temp) {
  return always_overlaps_tstzspan_temporal(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tstzspanset_temporal_w(const SpanSet * ss, const Temporal * temp) {
  return always_overlaps_tstzspanset_temporal(ss, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_bool_tbool_w(int b, const Temporal * temp) {
  return ever_eq_bool_tbool((bool) b, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_float_tfloat_w(double d, const Temporal * temp) {
  return ever_eq_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_int_tint_w(int32 i, const Temporal * temp) {
  return ever_eq_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tbool_bool_w(const Temporal * temp, int b) {
  return ever_eq_tbool_bool(temp, (bool) b);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_eq_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = ever_eq_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tfloat_float_w(const Temporal * temp, double d) {
  return ever_eq_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tint_int_w(const Temporal * temp, int32 i) {
  return ever_eq_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return ever_eq_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return ever_eq_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = ever_eq_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int ever_ge_float_tfloat_w(double d, const Temporal * temp) {
  return ever_ge_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ge_int_tint_w(int32 i, const Temporal * temp) {
  return ever_ge_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ge_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ge_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ge_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = ever_ge_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int ever_ge_tfloat_float_w(const Temporal * temp, double d) {
  return ever_ge_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
int ever_ge_tint_int_w(const Temporal * temp, int32 i) {
  return ever_ge_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int ever_ge_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return ever_ge_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ge_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return ever_ge_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int ever_ge_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = ever_ge_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int ever_gt_float_tfloat_w(double d, const Temporal * temp) {
  return ever_gt_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_gt_int_tint_w(int32 i, const Temporal * temp) {
  return ever_gt_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_gt_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_gt_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_gt_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = ever_gt_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int ever_gt_tfloat_float_w(const Temporal * temp, double d) {
  return ever_gt_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
int ever_gt_tint_int_w(const Temporal * temp, int32 i) {
  return ever_gt_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int ever_gt_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return ever_gt_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_gt_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return ever_gt_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int ever_gt_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = ever_gt_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int ever_le_float_tfloat_w(double d, const Temporal * temp) {
  return ever_le_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_le_int_tint_w(int32 i, const Temporal * temp) {
  return ever_le_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_le_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_le_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_le_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = ever_le_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int ever_le_tfloat_float_w(const Temporal * temp, double d) {
  return ever_le_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
int ever_le_tint_int_w(const Temporal * temp, int32 i) {
  return ever_le_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int ever_le_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return ever_le_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_le_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return ever_le_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int ever_le_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = ever_le_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int ever_lt_float_tfloat_w(double d, const Temporal * temp) {
  return ever_lt_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_lt_int_tint_w(int32 i, const Temporal * temp) {
  return ever_lt_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_lt_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_lt_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_lt_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = ever_lt_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int ever_lt_tfloat_float_w(const Temporal * temp, double d) {
  return ever_lt_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
int ever_lt_tint_int_w(const Temporal * temp, int32 i) {
  return ever_lt_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int ever_lt_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return ever_lt_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_lt_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return ever_lt_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int ever_lt_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = ever_lt_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_bool_tbool_w(int b, const Temporal * temp) {
  return ever_ne_bool_tbool((bool) b, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_float_tfloat_w(double d, const Temporal * temp) {
  return ever_ne_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_int_tint_w(int32 i, const Temporal * temp) {
  return ever_ne_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tbool_bool_w(const Temporal * temp, int b) {
  return ever_ne_tbool_bool(temp, (bool) b);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ne_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = ever_ne_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tfloat_float_w(const Temporal * temp, double d) {
  return ever_ne_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tint_int_w(const Temporal * temp, int32 i) {
  return ever_ne_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return ever_ne_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return ever_ne_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  int _r = ever_ne_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return ever_overlaps_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_overlaps_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_temporal_tstzspan_w(const Temporal * temp, const Span * s) {
  return ever_overlaps_temporal_tstzspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_temporal_tstzspanset_w(const Temporal * temp, const SpanSet * ss) {
  return ever_overlaps_temporal_tstzspanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return ever_overlaps_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tstzspan_temporal_w(const Span * s, const Temporal * temp) {
  return ever_overlaps_tstzspan_temporal(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tstzspanset_temporal_w(const SpanSet * ss, const Temporal * temp) {
  return ever_overlaps_tstzspanset_temporal(ss, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return teq_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_bool_tbool_w(int b, const Temporal * temp) {
  return teq_bool_tbool((bool) b, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_float_tfloat_w(double d, const Temporal * temp) {
  return teq_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_int_tint_w(int32 i, const Temporal * temp) {
  return teq_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return teq_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_tbool_bool_w(const Temporal * temp, int b) {
  return teq_tbool_bool(temp, (bool) b);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return teq_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = teq_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_tfloat_float_w(const Temporal * temp, double d) {
  return teq_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_tint_int_w(const Temporal * temp, int32 i) {
  return teq_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = teq_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tge_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return tge_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tge_float_tfloat_w(double d, const Temporal * temp) {
  return tge_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tge_int_tint_w(int32 i, const Temporal * temp) {
  return tge_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tge_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return tge_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tge_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = tge_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tge_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return tge_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tge_tfloat_float_w(const Temporal * temp, double d) {
  return tge_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tge_tint_int_w(const Temporal * temp, int32 i) {
  return tge_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tge_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = tge_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgt_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return tgt_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgt_float_tfloat_w(double d, const Temporal * temp) {
  return tgt_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgt_int_tint_w(int32 i, const Temporal * temp) {
  return tgt_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgt_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return tgt_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgt_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = tgt_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgt_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return tgt_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgt_tfloat_float_w(const Temporal * temp, double d) {
  return tgt_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgt_tint_int_w(const Temporal * temp, int32 i) {
  return tgt_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgt_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = tgt_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tle_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return tle_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tle_float_tfloat_w(double d, const Temporal * temp) {
  return tle_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tle_int_tint_w(int32 i, const Temporal * temp) {
  return tle_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tle_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return tle_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tle_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = tle_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tle_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return tle_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tle_tfloat_float_w(const Temporal * temp, double d) {
  return tle_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tle_tint_int_w(const Temporal * temp, int32 i) {
  return tle_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tle_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = tle_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tlt_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return tlt_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tlt_float_tfloat_w(double d, const Temporal * temp) {
  return tlt_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tlt_int_tint_w(int32 i, const Temporal * temp) {
  return tlt_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tlt_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return tlt_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tlt_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = tlt_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tlt_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return tlt_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tlt_tfloat_float_w(const Temporal * temp, double d) {
  return tlt_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tlt_tint_int_w(const Temporal * temp, int32 i) {
  return tlt_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tlt_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = tlt_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_bigint_tbigint_w(int64 i, const Temporal * temp) {
  return tne_bigint_tbigint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_bool_tbool_w(int b, const Temporal * temp) {
  return tne_bool_tbool((bool) b, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_float_tfloat_w(double d, const Temporal * temp) {
  return tne_float_tfloat(d, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_int_tint_w(int32 i, const Temporal * temp) {
  return tne_int_tint(i, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return tne_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_tbool_bool_w(const Temporal * temp, int b) {
  return tne_tbool_bool(temp, (bool) b);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return tne_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = tne_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_tfloat_float_w(const Temporal * temp, double d) {
  return tne_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_tint_int_w(const Temporal * temp, int32 i) {
  return tne_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = tne_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Span * temporal_spans_w(const Temporal * temp, int * count) {
  return temporal_spans(temp, count);
}

EMSCRIPTEN_KEEPALIVE
Span * temporal_merge_each_n_spans_w(const Temporal * temp, int elem_count, int * count) {
  return temporal_merge_each_n_spans(temp, elem_count, count);
}

EMSCRIPTEN_KEEPALIVE
Span * temporal_merge_n_spans_w(const Temporal * temp, int span_count, int * count) {
  return temporal_merge_n_spans(temp, span_count, count);
}

EMSCRIPTEN_KEEPALIVE
Span * temporal_merge_query_spans_w(const Temporal * temp, const Span * query, int * count) {
  return temporal_merge_query_spans(temp, query, count);
}

EMSCRIPTEN_KEEPALIVE
Span * temporal_split_each_n_spans_w(const Temporal * temp, int elem_count, int * count) {
  return temporal_split_each_n_spans(temp, elem_count, count);
}

EMSCRIPTEN_KEEPALIVE
Span * temporal_split_n_spans_w(const Temporal * temp, int span_count, int * count) {
  return temporal_split_n_spans(temp, span_count, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tnumber_merge_each_n_tboxes_w(const Temporal * temp, int elem_count, int * count) {
  return tnumber_merge_each_n_tboxes(temp, elem_count, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tnumber_merge_n_tboxes_w(const Temporal * temp, int box_count, int * count) {
  return tnumber_merge_n_tboxes(temp, box_count, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tnumber_merge_query_tboxes_w(const Temporal * temp, const TBox * query, int * count) {
  return tnumber_merge_query_tboxes(temp, query, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tnumber_split_each_n_tboxes_w(const Temporal * temp, int elem_count, int * count) {
  return tnumber_split_each_n_tboxes(temp, elem_count, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tnumber_split_n_tboxes_w(const Temporal * temp, int box_count, int * count) {
  return tnumber_split_n_tboxes(temp, box_count, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tnumber_tboxes_w(const Temporal * temp, int * count) {
  return tnumber_tboxes(temp, count);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_numspan_tnumber_w(const Span * s, const Temporal * temp) {
  return (int) adjacent_numspan_tnumber(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return (int) adjacent_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) adjacent_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_temporal_tstzspan_w(const Temporal * temp, const Span * s) {
  return (int) adjacent_temporal_tstzspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_temporal_tstzspanset_w(const Temporal * temp, const SpanSet * ss) {
  return (int) adjacent_temporal_tstzspanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tnumber_numspan_w(const Temporal * temp, const Span * s) {
  return (int) adjacent_tnumber_numspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return (int) adjacent_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) adjacent_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tstzspan_temporal_w(const Span * s, const Temporal * temp) {
  return (int) adjacent_tstzspan_temporal(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tstzspanset_temporal_w(const SpanSet * ss, const Temporal * temp) {
  return (int) adjacent_tstzspanset_temporal(ss, temp);
}

EMSCRIPTEN_KEEPALIVE
int contained_numspan_tnumber_w(const Span * s, const Temporal * temp) {
  return (int) contained_numspan_tnumber(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int contained_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return (int) contained_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int contained_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) contained_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int contained_temporal_tstzspan_w(const Temporal * temp, const Span * s) {
  return (int) contained_temporal_tstzspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_temporal_tstzspanset_w(const Temporal * temp, const SpanSet * ss) {
  return (int) contained_temporal_tstzspanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
int contained_tnumber_numspan_w(const Temporal * temp, const Span * s) {
  return (int) contained_tnumber_numspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return (int) contained_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contained_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) contained_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int contained_tstzspan_temporal_w(const Span * s, const Temporal * temp) {
  return (int) contained_tstzspan_temporal(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int contained_tstzspanset_temporal_w(const SpanSet * ss, const Temporal * temp) {
  return (int) contained_tstzspanset_temporal(ss, temp);
}

EMSCRIPTEN_KEEPALIVE
int contains_numspan_tnumber_w(const Span * s, const Temporal * temp) {
  return (int) contains_numspan_tnumber(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int contains_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return (int) contains_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int contains_temporal_tstzspan_w(const Temporal * temp, const Span * s) {
  return (int) contains_temporal_tstzspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_temporal_tstzspanset_w(const Temporal * temp, const SpanSet * ss) {
  return (int) contains_temporal_tstzspanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
int contains_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) contains_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int contains_tnumber_numspan_w(const Temporal * temp, const Span * s) {
  return (int) contains_tnumber_numspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return (int) contains_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contains_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) contains_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int contains_tstzspan_temporal_w(const Span * s, const Temporal * temp) {
  return (int) contains_tstzspan_temporal(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int contains_tstzspanset_temporal_w(const SpanSet * ss, const Temporal * temp) {
  return (int) contains_tstzspanset_temporal(ss, temp);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_numspan_tnumber_w(const Span * s, const Temporal * temp) {
  return (int) overlaps_numspan_tnumber(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return (int) overlaps_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overlaps_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int temporal_time_overlaps_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) temporal_time_overlaps(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_temporal_tstzspan_w(const Temporal * temp, const Span * s) {
  return (int) overlaps_temporal_tstzspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_temporal_tstzspanset_w(const Temporal * temp, const SpanSet * ss) {
  return (int) overlaps_temporal_tstzspanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tnumber_numspan_w(const Temporal * temp, const Span * s) {
  return (int) overlaps_tnumber_numspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return (int) overlaps_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overlaps_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tstzspan_temporal_w(const Span * s, const Temporal * temp) {
  return (int) overlaps_tstzspan_temporal(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tstzspanset_temporal_w(const SpanSet * ss, const Temporal * temp) {
  return (int) overlaps_tstzspanset_temporal(ss, temp);
}

EMSCRIPTEN_KEEPALIVE
int same_numspan_tnumber_w(const Span * s, const Temporal * temp) {
  return (int) same_numspan_tnumber(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int same_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return (int) same_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int same_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) same_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int same_temporal_tstzspan_w(const Temporal * temp, const Span * s) {
  return (int) same_temporal_tstzspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int same_temporal_tstzspanset_w(const Temporal * temp, const SpanSet * ss) {
  return (int) same_temporal_tstzspanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
int same_tnumber_numspan_w(const Temporal * temp, const Span * s) {
  return (int) same_tnumber_numspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int same_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return (int) same_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int same_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) same_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int same_tstzspan_temporal_w(const Span * s, const Temporal * temp) {
  return (int) same_tstzspan_temporal(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int same_tstzspanset_temporal_w(const SpanSet * ss, const Temporal * temp) {
  return (int) same_tstzspanset_temporal(ss, temp);
}

EMSCRIPTEN_KEEPALIVE
int after_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return (int) after_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int after_temporal_tstzspan_w(const Temporal * temp, const Span * s) {
  return (int) after_temporal_tstzspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int after_temporal_tstzspanset_w(const Temporal * temp, const SpanSet * ss) {
  return (int) after_temporal_tstzspanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
int after_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) after_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int after_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return (int) after_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int after_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) after_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int after_tstzspan_temporal_w(const Span * s, const Temporal * temp) {
  return (int) after_tstzspan_temporal(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int after_tstzspanset_temporal_w(const SpanSet * ss, const Temporal * temp) {
  return (int) after_tstzspanset_temporal(ss, temp);
}

EMSCRIPTEN_KEEPALIVE
int before_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return (int) before_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int before_temporal_tstzspan_w(const Temporal * temp, const Span * s) {
  return (int) before_temporal_tstzspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int before_temporal_tstzspanset_w(const Temporal * temp, const SpanSet * ss) {
  return (int) before_temporal_tstzspanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
int before_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) before_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int before_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return (int) before_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int before_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) before_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int before_tstzspan_temporal_w(const Span * s, const Temporal * temp) {
  return (int) before_tstzspan_temporal(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int before_tstzspanset_temporal_w(const SpanSet * ss, const Temporal * temp) {
  return (int) before_tstzspanset_temporal(ss, temp);
}

EMSCRIPTEN_KEEPALIVE
int left_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return (int) left_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int left_numspan_tnumber_w(const Span * s, const Temporal * temp) {
  return (int) left_numspan_tnumber(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int left_tnumber_numspan_w(const Temporal * temp, const Span * s) {
  return (int) left_tnumber_numspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int left_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return (int) left_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int left_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) left_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return (int) overafter_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overafter_temporal_tstzspan_w(const Temporal * temp, const Span * s) {
  return (int) overafter_temporal_tstzspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int overafter_temporal_tstzspanset_w(const Temporal * temp, const SpanSet * ss) {
  return (int) overafter_temporal_tstzspanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
int overafter_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overafter_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return (int) overafter_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overafter_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tstzspan_temporal_w(const Span * s, const Temporal * temp) {
  return (int) overafter_tstzspan_temporal(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tstzspanset_temporal_w(const SpanSet * ss, const Temporal * temp) {
  return (int) overafter_tstzspanset_temporal(ss, temp);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return (int) overbefore_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_temporal_tstzspan_w(const Temporal * temp, const Span * s) {
  return (int) overbefore_temporal_tstzspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_temporal_tstzspanset_w(const Temporal * temp, const SpanSet * ss) {
  return (int) overbefore_temporal_tstzspanset(temp, ss);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_temporal_temporal_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overbefore_temporal_temporal(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return (int) overbefore_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overbefore_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tstzspan_temporal_w(const Span * s, const Temporal * temp) {
  return (int) overbefore_tstzspan_temporal(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tstzspanset_temporal_w(const SpanSet * ss, const Temporal * temp) {
  return (int) overbefore_tstzspanset_temporal(ss, temp);
}

EMSCRIPTEN_KEEPALIVE
int overleft_numspan_tnumber_w(const Span * s, const Temporal * temp) {
  return (int) overleft_numspan_tnumber(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int overleft_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return (int) overleft_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overleft_tnumber_numspan_w(const Temporal * temp, const Span * s) {
  return (int) overleft_tnumber_numspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int overleft_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return (int) overleft_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overleft_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overleft_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overright_numspan_tnumber_w(const Span * s, const Temporal * temp) {
  return (int) overright_numspan_tnumber(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int overright_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return (int) overright_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overright_tnumber_numspan_w(const Temporal * temp, const Span * s) {
  return (int) overright_tnumber_numspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int overright_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return (int) overright_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overright_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overright_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int right_numspan_tnumber_w(const Span * s, const Temporal * temp) {
  return (int) right_numspan_tnumber(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int right_tbox_tnumber_w(const TBox * bbox, const Temporal * temp) {
  return (int) right_tbox_tnumber(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int right_tnumber_numspan_w(const Temporal * temp, const Span * s) {
  return (int) right_tnumber_numspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int right_tnumber_tbox_w(const Temporal * temp, const TBox * bbox) {
  return (int) right_tnumber_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int right_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) right_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tand_bool_tbool_w(int b, const Temporal * temp) {
  return tand_bool_tbool((bool) b, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tand_tbool_bool_w(const Temporal * temp, int b) {
  return tand_tbool_bool(temp, (bool) b);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tand_tbool_tbool_w(const Temporal * temp1, const Temporal * temp2) {
  return tand_tbool_tbool(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
SpanSet * tbool_when_true_w(const Temporal * temp) {
  return tbool_when_true(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnot_tbool_w(const Temporal * temp) {
  return tnot_tbool(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tor_bool_tbool_w(int b, const Temporal * temp) {
  return tor_bool_tbool((bool) b, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tor_tbool_bool_w(const Temporal * temp, int b) {
  return tor_tbool_bool(temp, (bool) b);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tor_tbool_tbool_w(const Temporal * temp1, const Temporal * temp2) {
  return tor_tbool_tbool(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * add_float_tfloat_w(double d, const Temporal * tnumber) {
  return add_float_tfloat(d, tnumber);
}

EMSCRIPTEN_KEEPALIVE
Temporal * add_int_tint_w(int32 i, const Temporal * tnumber) {
  return add_int_tint(i, tnumber);
}

EMSCRIPTEN_KEEPALIVE
Temporal * add_tfloat_float_w(const Temporal * tnumber, double d) {
  return add_tfloat_float(tnumber, d);
}

EMSCRIPTEN_KEEPALIVE
Temporal * add_tint_int_w(const Temporal * tnumber, int32 i) {
  return add_tint_int(tnumber, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * add_bigint_tbigint_w(int64 i, const Temporal * tnumber) {
  return add_bigint_tbigint(i, tnumber);
}

EMSCRIPTEN_KEEPALIVE
Temporal * add_tbigint_bigint_w(const Temporal * tnumber, int64 i) {
  return add_tbigint_bigint(tnumber, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * add_tnumber_tnumber_w(const Temporal * tnumber1, const Temporal * tnumber2) {
  return add_tnumber_tnumber(tnumber1, tnumber2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * div_float_tfloat_w(double d, const Temporal * tnumber) {
  return div_float_tfloat(d, tnumber);
}

EMSCRIPTEN_KEEPALIVE
Temporal * div_int_tint_w(int32 i, const Temporal * tnumber) {
  return div_int_tint(i, tnumber);
}

EMSCRIPTEN_KEEPALIVE
Temporal * div_tfloat_float_w(const Temporal * tnumber, double d) {
  return div_tfloat_float(tnumber, d);
}

EMSCRIPTEN_KEEPALIVE
Temporal * div_tint_int_w(const Temporal * tnumber, int32 i) {
  return div_tint_int(tnumber, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * div_bigint_tbigint_w(int64 i, const Temporal * tnumber) {
  return div_bigint_tbigint(i, tnumber);
}

EMSCRIPTEN_KEEPALIVE
Temporal * div_tbigint_bigint_w(const Temporal * tnumber, int64 i) {
  return div_tbigint_bigint(tnumber, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * div_tnumber_tnumber_w(const Temporal * tnumber1, const Temporal * tnumber2) {
  return div_tnumber_tnumber(tnumber1, tnumber2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * mul_float_tfloat_w(double d, const Temporal * tnumber) {
  return mul_float_tfloat(d, tnumber);
}

EMSCRIPTEN_KEEPALIVE
Temporal * mul_int_tint_w(int32 i, const Temporal * tnumber) {
  return mul_int_tint(i, tnumber);
}

EMSCRIPTEN_KEEPALIVE
Temporal * mul_tfloat_float_w(const Temporal * tnumber, double d) {
  return mul_tfloat_float(tnumber, d);
}

EMSCRIPTEN_KEEPALIVE
Temporal * mul_tint_int_w(const Temporal * tnumber, int32 i) {
  return mul_tint_int(tnumber, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * mul_bigint_tbigint_w(int64 i, const Temporal * tnumber) {
  return mul_bigint_tbigint(i, tnumber);
}

EMSCRIPTEN_KEEPALIVE
Temporal * mul_tbigint_bigint_w(const Temporal * tnumber, int64 i) {
  return mul_tbigint_bigint(tnumber, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * mul_tnumber_tnumber_w(const Temporal * tnumber1, const Temporal * tnumber2) {
  return mul_tnumber_tnumber(tnumber1, tnumber2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * sub_float_tfloat_w(double d, const Temporal * tnumber) {
  return sub_float_tfloat(d, tnumber);
}

EMSCRIPTEN_KEEPALIVE
Temporal * sub_int_tint_w(int32 i, const Temporal * tnumber) {
  return sub_int_tint(i, tnumber);
}

EMSCRIPTEN_KEEPALIVE
Temporal * sub_tfloat_float_w(const Temporal * tnumber, double d) {
  return sub_tfloat_float(tnumber, d);
}

EMSCRIPTEN_KEEPALIVE
Temporal * sub_tint_int_w(const Temporal * tnumber, int32 i) {
  return sub_tint_int(tnumber, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * sub_bigint_tbigint_w(int64 i, const Temporal * tnumber) {
  return sub_bigint_tbigint(i, tnumber);
}

EMSCRIPTEN_KEEPALIVE
Temporal * sub_tbigint_bigint_w(const Temporal * tnumber, int64 i) {
  return sub_tbigint_bigint(tnumber, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * sub_tnumber_tnumber_w(const Temporal * tnumber1, const Temporal * tnumber2) {
  return sub_tnumber_tnumber(tnumber1, tnumber2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_derivative_w(const Temporal * temp) {
  return temporal_derivative(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_exp_w(const Temporal * temp) {
  return tfloat_exp(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_ln_w(const Temporal * temp) {
  return tfloat_ln(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_log10_w(const Temporal * temp) {
  return tfloat_log10(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_sin_w(const Temporal * temp) {
  return tfloat_sin(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_cos_w(const Temporal * temp) {
  return tfloat_cos(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tfloat_tan_w(const Temporal * temp) {
  return tfloat_tan(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnumber_abs_w(const Temporal * temp) {
  return tnumber_abs(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnumber_trend_w(const Temporal * temp) {
  return tnumber_trend(temp);
}

EMSCRIPTEN_KEEPALIVE
double float_angular_difference_w(double degrees1, double degrees2) {
  return float_angular_difference(degrees1, degrees2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnumber_angular_difference_w(const Temporal * temp) {
  return tnumber_angular_difference(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnumber_delta_value_w(const Temporal * temp) {
  return tnumber_delta_value(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * textcat_text_ttext_w(const char * txt, const Temporal * temp) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = textcat_text_ttext(_txt_txt, temp);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * textcat_ttext_text_w(const Temporal * temp, const char * txt) {
  text *_txt_txt = cstring_to_text(txt);
  Temporal * _r = textcat_ttext_text(temp, _txt_txt);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * textcat_ttext_ttext_w(const Temporal * temp1, const Temporal * temp2) {
  return textcat_ttext_ttext(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttext_initcap_w(const Temporal * temp) {
  return ttext_initcap(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttext_upper_w(const Temporal * temp) {
  return ttext_upper(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttext_lower_w(const Temporal * temp) {
  return ttext_lower(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return tdistance_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tfloat_float_w(const Temporal * temp, double d) {
  return tdistance_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tint_int_w(const Temporal * temp, int i) {
  return tdistance_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tnumber_tnumber_w(const Temporal * temp1, const Temporal * temp2) {
  return tdistance_tnumber_tnumber(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_tstzspan_temporal_w(const Span * s, const Temporal * temp) {
  return distance_tstzspan_temporal(s, temp);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_tstzspanset_temporal_w(const SpanSet * ss, const Temporal * temp) {
  return distance_tstzspanset_temporal(ss, temp);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_tstzspan_tbox_w(const Span * s, const TBox * bbox) {
  return distance_tstzspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_tstzspanset_tbox_w(const SpanSet * ss, const TBox * bbox) {
  return distance_tstzspanset_tbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int64 nad_bigintspan_tbox_w(const Span * s, const TBox * bbox) {
  return nad_bigintspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
double nad_tbox_tbox_w(const TBox * box1, const TBox * box2) {
  return nad_tbox_tbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
double nad_floatspan_tbox_w(const Span * s, const TBox * bbox) {
  return nad_floatspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int32 nad_intspan_tbox_w(const Span * s, const TBox * bbox) {
  return nad_intspan_tbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
double nad_tfloat_float_w(const Temporal * temp, double d) {
  return nad_tfloat_float(temp, d);
}

EMSCRIPTEN_KEEPALIVE
double nad_tfloat_floatspan_w(const Temporal * temp, const Span * s) {
  return nad_tfloat_floatspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
double nad_tfloat_tfloat_w(const Temporal * temp1, const Temporal * temp2) {
  return nad_tfloat_tfloat(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
double nad_tfloat_tbox_w(const Temporal * temp, const TBox * bbox) {
  return nad_tfloat_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int64 nad_tbigint_bigint_w(const Temporal * temp, int64 i) {
  return nad_tbigint_bigint(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int64 nad_tbigint_bigintspan_w(const Temporal * temp, const Span * s) {
  return nad_tbigint_bigintspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int64 nad_tbigint_tbox_w(const Temporal * temp, const TBox * bbox) {
  return nad_tbigint_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int64 nad_tbigint_tbigint_w(const Temporal * temp1, const Temporal * temp2) {
  return nad_tbigint_tbigint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int32 nad_tint_int_w(const Temporal * temp, int32 i) {
  return nad_tint_int(temp, i);
}

EMSCRIPTEN_KEEPALIVE
int32 nad_tint_intspan_w(const Temporal * temp, const Span * s) {
  return nad_tint_intspan(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int32 nad_tint_tbox_w(const Temporal * temp, const TBox * bbox) {
  return nad_tint_tbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int32 nad_tint_tint_w(const Temporal * temp1, const Temporal * temp2) {
  return nad_tint_tint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
void skiplist_free_w(SkipList * list) {
  skiplist_free(list);
}

EMSCRIPTEN_KEEPALIVE
SkipList * taggstate_deserialize_w(const uint8 * bytes, size_t size) {
  return taggstate_deserialize(bytes, size);
}

EMSCRIPTEN_KEEPALIVE
uint8 * taggstate_serialize_w(SkipList * state, size_t * size_out) {
  return taggstate_serialize(state, size_out);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tbigint_tmax_transfn_w(SkipList * state, const Temporal * temp) {
  return tbigint_tmax_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tbigint_tmin_transfn_w(SkipList * state, const Temporal * temp) {
  return tbigint_tmin_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tbigint_tsum_transfn_w(SkipList * state, const Temporal * temp) {
  return tbigint_tsum_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tbigint_wmax_transfn_w(SkipList * state, const Temporal * temp, const Interval * interv) {
  return tbigint_wmax_transfn(state, temp, interv);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tbigint_wmin_transfn_w(SkipList * state, const Temporal * temp, const Interval * interv) {
  return tbigint_wmin_transfn(state, temp, interv);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tbigint_wsum_transfn_w(SkipList * state, const Temporal * temp, const Interval * interv) {
  return tbigint_wsum_transfn(state, temp, interv);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tbool_tand_transfn_w(SkipList * state, const Temporal * temp) {
  return tbool_tand_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tbool_tand_combinefn_w(SkipList * state1, SkipList * state2) {
  return tbool_tand_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tbool_tor_transfn_w(SkipList * state, const Temporal * temp) {
  return tbool_tor_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tbool_tor_combinefn_w(SkipList * state1, SkipList * state2) {
  return tbool_tor_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_app_tinst_transfn_w(Temporal * state, const TInstant * inst, interpType interp, double maxdist, const Interval * maxt) {
  return temporal_app_tinst_transfn(state, inst, interp, maxdist, maxt);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_app_tseq_transfn_w(Temporal * state, const TSequence * seq) {
  return temporal_app_tseq_transfn(state, seq);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_append_finalfn_w(const Temporal * state) {
  return temporal_append_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
Span * temporal_extent_transfn_w(Span * state, const Temporal * temp) {
  return temporal_extent_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_tagg_finalfn_w(SkipList * state) {
  return temporal_tagg_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
SkipList * temporal_tcount_transfn_w(SkipList * state, const Temporal * temp) {
  return temporal_tcount_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * temporal_tcount_combinefn_w(SkipList * state1, SkipList * state2) {
  return temporal_tcount_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
SkipList * temporal_tmax_combinefn_w(SkipList * state1, SkipList * state2) {
  return temporal_tmax_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
SkipList * temporal_tmin_combinefn_w(SkipList * state1, SkipList * state2) {
  return temporal_tmin_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
SkipList * temporal_wcount_transfn_w(SkipList * state, const Temporal * temp, const Interval * interv) {
  return temporal_wcount_transfn(state, temp, interv);
}

EMSCRIPTEN_KEEPALIVE
SkipList * temporal_to_taggstate_w(const Temporal * temp) {
  return temporal_to_taggstate(temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tfloat_tmax_transfn_w(SkipList * state, const Temporal * temp) {
  return tfloat_tmax_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tfloat_tmin_transfn_w(SkipList * state, const Temporal * temp) {
  return tfloat_tmin_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tfloat_tsum_transfn_w(SkipList * state, const Temporal * temp) {
  return tfloat_tsum_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tfloat_wmax_transfn_w(SkipList * state, const Temporal * temp, const Interval * interv) {
  return tfloat_wmax_transfn(state, temp, interv);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tfloat_wmin_transfn_w(SkipList * state, const Temporal * temp, const Interval * interv) {
  return tfloat_wmin_transfn(state, temp, interv);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tfloat_wsum_transfn_w(SkipList * state, const Temporal * temp, const Interval * interv) {
  return tfloat_wsum_transfn(state, temp, interv);
}

EMSCRIPTEN_KEEPALIVE
SkipList * timestamptz_tcount_transfn_w(SkipList * state, long long t) {
  return timestamptz_tcount_transfn(state, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tint_tmax_transfn_w(SkipList * state, const Temporal * temp) {
  return tint_tmax_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tint_tmin_transfn_w(SkipList * state, const Temporal * temp) {
  return tint_tmin_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tint_tsum_transfn_w(SkipList * state, const Temporal * temp) {
  return tint_tsum_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tint_wmax_transfn_w(SkipList * state, const Temporal * temp, const Interval * interv) {
  return tint_wmax_transfn(state, temp, interv);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tint_wmin_transfn_w(SkipList * state, const Temporal * temp, const Interval * interv) {
  return tint_wmin_transfn(state, temp, interv);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tint_wsum_transfn_w(SkipList * state, const Temporal * temp, const Interval * interv) {
  return tint_wsum_transfn(state, temp, interv);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_extent_transfn_w(TBox * state, const TBox * bbox) {
  return tbox_extent_transfn(state, bbox);
}

EMSCRIPTEN_KEEPALIVE
TBox * tnumber_extent_transfn_w(TBox * state, const Temporal * temp) {
  return tnumber_extent_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnumber_tavg_finalfn_w(SkipList * state) {
  return tnumber_tavg_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tnumber_tavg_transfn_w(SkipList * state, const Temporal * temp) {
  return tnumber_tavg_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tnumber_tavg_combinefn_w(SkipList * state1, SkipList * state2) {
  return tnumber_tavg_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tnumber_tsum_combinefn_w(SkipList * state1, SkipList * state2) {
  return tnumber_tsum_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tnumber_wavg_transfn_w(SkipList * state, const Temporal * temp, const Interval * interv) {
  return tnumber_wavg_transfn(state, temp, interv);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tstzset_tcount_transfn_w(SkipList * state, const Set * s) {
  return tstzset_tcount_transfn(state, s);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tstzspan_tcount_transfn_w(SkipList * state, const Span * s) {
  return tstzspan_tcount_transfn(state, s);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tstzspanset_tcount_transfn_w(SkipList * state, const SpanSet * ss) {
  return tstzspanset_tcount_transfn(state, ss);
}

EMSCRIPTEN_KEEPALIVE
SkipList * temporal_merge_transfn_w(SkipList * state, const Temporal * temp) {
  return temporal_merge_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * temporal_merge_combinefn_w(SkipList * state1, SkipList * state2) {
  return temporal_merge_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
SkipList * ttext_tmax_transfn_w(SkipList * state, const Temporal * temp) {
  return ttext_tmax_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * ttext_tmin_transfn_w(SkipList * state, const Temporal * temp) {
  return ttext_tmin_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
TemporalStats * temporal_stats_deserialize_w(const uint8 * bytes, size_t size) {
  return temporal_stats_deserialize(bytes, size);
}

EMSCRIPTEN_KEEPALIVE
TemporalStats * temporal_stats_finalfn_w(const StatsState * state) {
  return temporal_stats_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
void temporal_stats_free_w(TemporalStats * stats) {
  temporal_stats_free(stats);
}

EMSCRIPTEN_KEEPALIVE
double temporal_stats_joinsel_w(const TemporalStats * stats1, MeosOper oper, const TemporalStats * stats2) {
  return temporal_stats_joinsel(stats1, oper, stats2);
}

EMSCRIPTEN_KEEPALIVE
TemporalStats * temporal_stats_make_w(Temporal ** temparr, int count, int nbins) {
  return temporal_stats_make(temparr, count, nbins);
}

EMSCRIPTEN_KEEPALIVE
double temporal_stats_sel_w(const TemporalStats * stats, MeosOper oper, const TBox * bbox) {
  return temporal_stats_sel(stats, oper, bbox);
}

EMSCRIPTEN_KEEPALIVE
uint8 * temporal_stats_serialize_w(const TemporalStats * stats, size_t * size_out) {
  return temporal_stats_serialize(stats, size_out);
}

EMSCRIPTEN_KEEPALIVE
SpanStats * temporal_stats_time_w(const TemporalStats * stats) {
  return temporal_stats_time(stats);
}

EMSCRIPTEN_KEEPALIVE
StatsState * temporal_stats_transfn_w(StatsState * state, const Temporal * temp, int nbins) {
  return temporal_stats_transfn(state, temp, nbins);
}

EMSCRIPTEN_KEEPALIVE
SpanStats * temporal_stats_value_w(const TemporalStats * stats) {
  return temporal_stats_value(stats);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_douglas_peucker_simplify_w(const Temporal * temp, double dist, int syncdist) {
  return temporal_douglas_peucker_simplify(temp, dist, (bool) syncdist);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_max_dist_simplify_w(const Temporal * temp, double dist, int syncdist) {
  return temporal_max_dist_simplify(temp, dist, (bool) syncdist);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_min_dist_simplify_w(const Temporal * temp, double dist) {
  return temporal_min_dist_simplify(temp, dist);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_min_time_delta_simplify_w(const Temporal * temp, const Interval * mint) {
  return temporal_min_time_delta_simplify(temp, mint);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_tprecision_w(const Temporal * temp, const Interval * duration, long long torigin, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  Temporal * _r = temporal_tprecision(temp, duration, (TimestampTz) torigin, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_tsample_w(const Temporal * temp, const Interval * duration, long long torigin, interpType interp, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  Temporal * _r = temporal_tsample(temp, duration, (TimestampTz) torigin, interp, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
double temporal_dyn_time_warp_distance_w(const Temporal * temp1, const Temporal * temp2, int spheroid) {
  return temporal_dyn_time_warp_distance(temp1, temp2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
Match * temporal_dyn_time_warp_path_w(const Temporal * temp1, const Temporal * temp2, int spheroid, int * count) {
  return temporal_dyn_time_warp_path(temp1, temp2, (bool) spheroid, count);
}

EMSCRIPTEN_KEEPALIVE
double temporal_frechet_distance_w(const Temporal * temp1, const Temporal * temp2, int spheroid) {
  return temporal_frechet_distance(temp1, temp2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
Match * temporal_frechet_distance_path_w(const Temporal * temp1, const Temporal * temp2, int spheroid, int * count) {
  return temporal_frechet_distance_path(temp1, temp2, (bool) spheroid, count);
}

EMSCRIPTEN_KEEPALIVE
double temporal_hausdorff_distance_w(const Temporal * temp1, const Temporal * temp2, int spheroid) {
  return temporal_hausdorff_distance(temp1, temp2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
double temporal_average_hausdorff_distance_w(const Temporal * temp1, const Temporal * temp2, int spheroid) {
  return temporal_average_hausdorff_distance(temp1, temp2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
double temporal_lcss_distance_w(const Temporal * temp1, const Temporal * temp2, double epsilon, int spheroid) {
  return temporal_lcss_distance(temp1, temp2, epsilon, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_extended_kalman_filter_w(const Temporal * temp, double gate, double q, double variance, int to_drop) {
  return temporal_extended_kalman_filter(temp, gate, q, variance, (bool) to_drop);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_reachability_filter_w(const Temporal * temp, double maxspeed) {
  return temporal_reachability_filter(temp, maxspeed);
}

EMSCRIPTEN_KEEPALIVE
ReachabilityState * temporal_reachability_filter_transfn_w(ReachabilityState * state, const TInstant * inst, double maxspeed) {
  return temporal_reachability_filter_transfn(state, inst, maxspeed);
}

EMSCRIPTEN_KEEPALIVE
Temporal * temporal_reachability_filter_finalfn_w(ReachabilityState * state) {
  return temporal_reachability_filter_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
TInstant ** reachabilitystate_instants_w(ReachabilityState * state, int * count) {
  return reachabilitystate_instants(state, count);
}

EMSCRIPTEN_KEEPALIVE
TInstant ** reachabilitystate_close_w(ReachabilityState * state, int * count) {
  return reachabilitystate_close(state, count);
}

EMSCRIPTEN_KEEPALIVE
void reachabilitystate_free_w(ReachabilityState * state) {
  reachabilitystate_free(state);
}

EMSCRIPTEN_KEEPALIVE
int reachabilitystate_kept_w(const ReachabilityState * state) {
  return reachabilitystate_kept(state);
}

EMSCRIPTEN_KEEPALIVE
int reachabilitystate_reports_w(const ReachabilityState * state) {
  return reachabilitystate_reports(state);
}

EMSCRIPTEN_KEEPALIVE
int reachabilitystate_unreachable_w(const ReachabilityState * state) {
  return reachabilitystate_unreachable(state);
}

EMSCRIPTEN_KEEPALIVE
ReachabilityState * reachabilitystate_deserialize_w(const uint8 * bytes, size_t size) {
  return reachabilitystate_deserialize(bytes, size);
}

EMSCRIPTEN_KEEPALIVE
uint8 * reachabilitystate_serialize_w(const ReachabilityState * state, size_t * size_out) {
  return reachabilitystate_serialize(state, size_out);
}

EMSCRIPTEN_KEEPALIVE
Span * temporal_time_bins_w(const Temporal * temp, const Interval * duration, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  Span * _r = temporal_time_bins(temp, duration, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal ** temporal_time_split_w(const Temporal * temp, const Interval * duration, long long torigin, int border_inc, const char * zone, TimestampTz ** bins, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  Temporal ** _r = temporal_time_split(temp, duration, (TimestampTz) torigin, (bool) border_inc, _txt_zone, bins, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TBox * tbigint_time_boxes_w(const Temporal * temp, const Interval * duration, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tbigint_time_boxes(temp, duration, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Span * tbigint_value_bins_w(const Temporal * temp, int64 vsize, int64 vorigin, int border_inc, int * count) {
  return tbigint_value_bins(temp, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbigint_value_boxes_w(const Temporal * temp, int64 vsize, int64 vorigin, int border_inc, int * count) {
  return tbigint_value_boxes(temp, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tbigint_value_split_w(const Temporal * temp, int64 vsize, int64 vorigin, int border_inc, int64 ** bins, int * count) {
  return tbigint_value_split(temp, vsize, vorigin, (bool) border_inc, bins, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbigint_value_time_boxes_w(const Temporal * temp, int64 vsize, const Interval * duration, int64 vorigin, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tbigint_value_time_boxes(temp, vsize, duration, vorigin, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tbigint_value_time_split_w(const Temporal * temp, int64 vsize, const Interval * duration, int64 vorigin, long long torigin, int border_inc, const char * zone, int64 ** value_bins, TimestampTz ** time_bins, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  Temporal ** _r = tbigint_value_time_split(temp, vsize, duration, vorigin, (TimestampTz) torigin, (bool) border_inc, _txt_zone, value_bins, time_bins, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TBox * tbigintbox_time_tiles_w(const TBox * bbox, const Interval * duration, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tbigintbox_time_tiles(bbox, duration, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TBox * tbigintbox_value_tiles_w(const TBox * bbox, int64 vsize, int64 vorigin, int border_inc, int * count) {
  return tbigintbox_value_tiles(bbox, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbigintbox_value_time_tiles_w(const TBox * bbox, int64 vsize, const Interval * duration, int64 vorigin, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tbigintbox_value_time_tiles(bbox, vsize, duration, vorigin, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_get_time_tile_w(long long t, const Interval * duration, long long torigin, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tbox_get_time_tile((TimestampTz) t, duration, (TimestampTz) torigin, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_get_value_tile_w(double value, double vsize, double vorigin) {
  return tbox_get_value_tile(value, vsize, vorigin);
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_get_value_time_tile_w(double value, long long t, double vsize, const Interval * duration, double vorigin, long long torigin, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tbox_get_value_time_tile(value, (TimestampTz) t, vsize, duration, vorigin, (TimestampTz) torigin, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TBox * tbox_time_tiles_w(const TBox * bbox, const Interval * duration, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tbox_time_tiles(bbox, duration, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TBox * tfloat_time_boxes_w(const Temporal * temp, const Interval * duration, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tfloat_time_boxes(temp, duration, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Span * tfloat_value_bins_w(const Temporal * temp, double vsize, double vorigin, int border_inc, int * count) {
  return tfloat_value_bins(temp, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tfloat_value_boxes_w(const Temporal * temp, double vsize, double vorigin, int border_inc, int * count) {
  return tfloat_value_boxes(temp, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tfloat_value_split_w(const Temporal * temp, double vsize, double vorigin, int border_inc, double ** bins, int * count) {
  return tfloat_value_split(temp, vsize, vorigin, (bool) border_inc, bins, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tfloat_value_time_boxes_w(const Temporal * temp, double vsize, const Interval * duration, double vorigin, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tfloat_value_time_boxes(temp, vsize, duration, vorigin, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tfloat_value_time_split_w(const Temporal * temp, double vsize, const Interval * duration, double vorigin, long long torigin, int border_inc, const char * zone, double ** value_bins, TimestampTz ** time_bins, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  Temporal ** _r = tfloat_value_time_split(temp, vsize, duration, vorigin, (TimestampTz) torigin, (bool) border_inc, _txt_zone, value_bins, time_bins, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TBox * tfloatbox_time_tiles_w(const TBox * bbox, const Interval * duration, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tfloatbox_time_tiles(bbox, duration, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TBox * tfloatbox_value_tiles_w(const TBox * bbox, double vsize, double vorigin, int border_inc, int * count) {
  return tfloatbox_value_tiles(bbox, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tfloatbox_value_time_tiles_w(const TBox * bbox, double vsize, const Interval * duration, double vorigin, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tfloatbox_value_time_tiles(bbox, vsize, duration, vorigin, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TBox * tint_time_boxes_w(const Temporal * temp, const Interval * duration, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tint_time_boxes(temp, duration, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Span * tint_value_bins_w(const Temporal * temp, int32 vsize, int32 vorigin, int border_inc, int * count) {
  return tint_value_bins(temp, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tint_value_boxes_w(const Temporal * temp, int32 vsize, int32 vorigin, int border_inc, int * count) {
  return tint_value_boxes(temp, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tint_value_split_w(const Temporal * temp, int32 vsize, int32 vorigin, int border_inc, int32 ** bins, int * count) {
  return tint_value_split(temp, vsize, vorigin, (bool) border_inc, bins, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tint_value_time_boxes_w(const Temporal * temp, int32 vsize, const Interval * duration, int32 vorigin, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tint_value_time_boxes(temp, vsize, duration, vorigin, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tint_value_time_split_w(const Temporal * temp, int32 vsize, const Interval * duration, int32 vorigin, long long torigin, int border_inc, const char * zone, int32 ** value_bins, TimestampTz ** time_bins, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  Temporal ** _r = tint_value_time_split(temp, vsize, duration, vorigin, (TimestampTz) torigin, (bool) border_inc, _txt_zone, value_bins, time_bins, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TBox * tintbox_time_tiles_w(const TBox * bbox, const Interval * duration, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tintbox_time_tiles(bbox, duration, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TBox * tintbox_value_tiles_w(const TBox * bbox, int vsize, int vorigin, int border_inc, int * count) {
  return tintbox_value_tiles(bbox, vsize, vorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
TBox * tintbox_value_time_tiles_w(const TBox * bbox, int vsize, const Interval * duration, int vorigin, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  TBox * _r = tintbox_value_time_tiles(bbox, vsize, duration, vorigin, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}


/* === meos_geo.h === */

EMSCRIPTEN_KEEPALIVE
BOX3D * box3d_make_w(double xmin, double xmax, double ymin, double ymax, double zmin, double zmax, int32 srid) {
  return box3d_make(xmin, xmax, ymin, ymax, zmin, zmax, srid);
}

EMSCRIPTEN_KEEPALIVE
BOX3D * box3d_in_w(const char * str) {
  return box3d_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * box3d_out_w(const BOX3D * bbox, int maxdd, size_t * size_out) {
  return box3d_out(bbox, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
GBOX * gbox_make_w(int hasz, int hasm, int geodetic, double xmin, double xmax, double ymin, double ymax, double zmin, double zmax, double mmin, double mmax) {
  return gbox_make((bool) hasz, (bool) hasm, (bool) geodetic, xmin, xmax, ymin, ymax, zmin, zmax, mmin, mmax);
}

EMSCRIPTEN_KEEPALIVE
GBOX * gbox_in_w(const char * str) {
  return gbox_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * gbox_out_w(const GBOX * bbox, int maxdd, size_t * size_out) {
  return gbox_out(bbox, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * geo_as_ewkb_w(const GSERIALIZED * gs, uint8 variant, size_t * size) {
  return geo_as_ewkb(gs, variant, size);
}

EMSCRIPTEN_KEEPALIVE
char ** geoarr_as_ewkt_w(const GSERIALIZED ** geoarr, int count, int maxdd) {
  return geoarr_as_ewkt(geoarr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
char ** geoarr_as_text_w(const GSERIALIZED ** geoarr, int count, int maxdd) {
  return geoarr_as_text(geoarr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
char * geo_as_ewkt_w(const GSERIALIZED * gs, int maxdd, size_t * size_out) {
  return geo_as_ewkt(gs, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * geo_as_geojson_w(const GSERIALIZED * gs, int option, int maxdd, const char * srs, size_t * size_out) {
  return geo_as_geojson(gs, option, maxdd, srs, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * geo_as_hexewkb_w(const GSERIALIZED * gs, uint8 variant, size_t * size_out) {
  return geo_as_hexewkb(gs, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * geo_as_hexwkb_w(const GSERIALIZED * gs, uint8 variant, size_t * size_out) {
  return geo_as_hexwkb(gs, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * geo_as_svg_w(const GSERIALIZED * gs, int relative, int maxdd, size_t * size_out) {
  return geo_as_svg(gs, (bool) relative, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * geo_as_text_w(const GSERIALIZED * gs, int maxdd, size_t * size_out) {
  return geo_as_text(gs, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * geo_as_wkb_w(const GSERIALIZED * gs, uint8 variant, size_t * size) {
  return geo_as_wkb(gs, variant, size);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_from_ewkb_w(const uint8 * wkb, size_t wkb_size, int32 srid) {
  return geo_from_ewkb(wkb, wkb_size, srid);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_from_geojson_w(const char * geojson) {
  return geo_from_geojson(geojson);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_from_text_w(const char * wkt, int32 srid) {
  return geo_from_text(wkt, srid);
}

EMSCRIPTEN_KEEPALIVE
char * geo_out_w(const GSERIALIZED * gs, size_t * size_out) {
  return geo_out(gs, size_out);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geog_from_ewkb_w(const uint8 * wkb, size_t wkb_size) {
  return geog_from_ewkb(wkb, wkb_size);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geog_from_ewkt_w(const char * ewkt) {
  return geog_from_ewkt(ewkt);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geog_from_geojson_w(const char * geojson) {
  return geog_from_geojson(geojson);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geog_from_hexewkb_w(const char * hexwkb) {
  return geog_from_hexewkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geog_in_w(const char * str, int32 typmod) {
  return geog_in(str, typmod);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_from_ewkt_w(const char * ewkt) {
  return geom_from_ewkt(ewkt);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_from_hexewkb_w(const char * hexwkb) {
  return geom_from_hexewkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_in_w(const char * str, int32 typmod) {
  return geom_in(str, typmod);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_copy_w(const GSERIALIZED * gs) {
  return geo_copy(gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geogpoint_make2d_w(int32 srid, double x, double y) {
  return geogpoint_make2d(srid, x, y);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geogpoint_make3dz_w(int32 srid, double x, double y, double z) {
  return geogpoint_make3dz(srid, x, y, z);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geompoint_make2d_w(int32 srid, double x, double y) {
  return geompoint_make2d(srid, x, y);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geompoint_make3dz_w(int32 srid, double x, double y, double z) {
  return geompoint_make3dz(srid, x, y, z);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_to_geog_w(const GSERIALIZED * geom) {
  return geom_to_geog(geom);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geog_to_geom_w(const GSERIALIZED * geog) {
  return geog_to_geom(geog);
}

EMSCRIPTEN_KEEPALIVE
int geo_is_empty_w(const GSERIALIZED * gs) {
  return (int) geo_is_empty(gs);
}

EMSCRIPTEN_KEEPALIVE
int geo_is_unitary_w(const GSERIALIZED * gs) {
  return (int) geo_is_unitary(gs);
}

EMSCRIPTEN_KEEPALIVE
int geo_mem_size_w(const GSERIALIZED * gs) {
  return geo_mem_size(gs);
}

EMSCRIPTEN_KEEPALIVE
double geo_area_w(const GSERIALIZED * gs, int spheroid) {
  return geo_area(gs, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_centroid_w(const GSERIALIZED * gs, int spheroid) {
  return geo_centroid(gs, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
double geo_length_w(const GSERIALIZED * gs, int spheroid) {
  return geo_length(gs, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
double geo_perimeter_w(const GSERIALIZED * gs, int spheroid) {
  return geo_perimeter(gs, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
const char * geo_typename_w(int geotype) {
  return geo_typename(geotype);
}

EMSCRIPTEN_KEEPALIVE
int geom_azimuth_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2, double *_out) {
  double r;
  if (!geom_azimuth(gs1, gs2, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int line_num_points_w(const GSERIALIZED * gs) {
  return line_num_points(gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * line_point_n_w(const GSERIALIZED * geom, int n) {
  return line_point_n(geom, n);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_affine_w(const GSERIALIZED * gs, double a, double b, double c, double d, double e, double f, double g, double h, double i, double xoff, double yoff, double zoff) {
  return geo_affine(gs, a, b, c, d, e, f, g, h, i, xoff, yoff, zoff);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_reverse_w(const GSERIALIZED * gs) {
  return geo_reverse(gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_rotate_w(const GSERIALIZED * gs, double angle, double x0, double y0) {
  return geo_rotate(gs, angle, x0, y0);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_rotate_origin_w(const GSERIALIZED * gs, double angle, const GSERIALIZED * origin) {
  return geo_rotate_origin(gs, angle, origin);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_rotate_x_w(const GSERIALIZED * gs, double angle) {
  return geo_rotate_x(gs, angle);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_rotate_y_w(const GSERIALIZED * gs, double angle) {
  return geo_rotate_y(gs, angle);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_rotate_z_w(const GSERIALIZED * gs, double angle) {
  return geo_rotate_z(gs, angle);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_round_w(const GSERIALIZED * gs, int maxdd) {
  return geo_round(gs, maxdd);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_scale_w(const GSERIALIZED * gs, double xfactor, double yfactor, double zfactor) {
  return geo_scale(gs, xfactor, yfactor, zfactor);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_scale_geo_w(const GSERIALIZED * gs, const GSERIALIZED * scale) {
  return geo_scale_geo(gs, scale);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_scale_geo_origin_w(const GSERIALIZED * gs, const GSERIALIZED * scale, const GSERIALIZED * sorigin) {
  return geo_scale_geo_origin(gs, scale, sorigin);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_segmentize_w(const GSERIALIZED * gs, double max_seg_length) {
  return geo_segmentize(gs, max_seg_length);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_translate_w(const GSERIALIZED * gs, double deltax, double deltay, double deltaz) {
  return geo_translate(gs, deltax, deltay, deltaz);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_transscale_w(const GSERIALIZED * gs, double deltax, double deltay, double xfactor, double yfactor) {
  return geo_transscale(gs, deltax, deltay, xfactor, yfactor);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_set_srid_w(const GSERIALIZED * gs, int32 srid) {
  return geo_set_srid(gs, srid);
}

EMSCRIPTEN_KEEPALIVE
int32 geo_srid_w(const GSERIALIZED * gs) {
  return geo_srid(gs);
}

EMSCRIPTEN_KEEPALIVE
const char * srid_srs_w(int32 srid, int short_crs) {
  return srid_srs(srid, (bool) short_crs);
}

EMSCRIPTEN_KEEPALIVE
int32 srs_srid_w(const char * srs) {
  return srs_srid(srs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_transform_w(const GSERIALIZED * geom, int32 srid_to) {
  return geo_transform(geom, srid_to);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_transform_pipeline_w(const GSERIALIZED * gs, const char * pipelinestr, int32 srid, int is_forward) {
  return geo_transform_pipeline(gs, pipelinestr, srid, (bool) is_forward);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_collect_garray_w(GSERIALIZED ** gsarr, int count) {
  return geo_collect_garray(gsarr, count);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_makeline_garray_w(GSERIALIZED ** gsarr, int count) {
  return geo_makeline_garray(gsarr, count);
}

EMSCRIPTEN_KEEPALIVE
int geo_num_points_w(const GSERIALIZED * gs) {
  return geo_num_points(gs);
}

EMSCRIPTEN_KEEPALIVE
int geo_num_geometries_w(const GSERIALIZED * gs) {
  return geo_num_geometries(gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_geometry_n_w(const GSERIALIZED * geom, int n) {
  return geo_geometry_n(geom, n);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED ** geo_pointarr_w(const GSERIALIZED * gs, int * count) {
  return geo_pointarr(gs, count);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_points_w(const GSERIALIZED * gs) {
  return geo_points(gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_array_union_w(GSERIALIZED ** gsarr, int count) {
  return geom_array_union(gsarr, count);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geog_array_union_w(GSERIALIZED ** gsarr, int count) {
  return geog_array_union(gsarr, count);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_boundary_w(const GSERIALIZED * gs) {
  return geom_boundary(gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_buffer_w(const GSERIALIZED * gs, double size, const char * options) {
  return geom_buffer(gs, size, options);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_convex_hull_w(const GSERIALIZED * gs) {
  return geom_convex_hull(gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_difference2d_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2) {
  return geom_difference2d(gs1, gs2);
}

EMSCRIPTEN_KEEPALIVE
int geom_is_simple_w(const GSERIALIZED * gs) {
  return (int) geom_is_simple(gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_intersection2d_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2) {
  return geom_intersection2d(gs1, gs2);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_intersection2d_coll_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2) {
  return geom_intersection2d_coll(gs1, gs2);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_minimum_bounding_radius_w(const GSERIALIZED * geom, double * radius) {
  return geom_minimum_bounding_radius(geom, radius);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_oriented_envelope_w(const GSERIALIZED * gs) {
  return geom_oriented_envelope(gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_symdifference2d_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2) {
  return geom_symdifference2d(gs1, gs2);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_unary_union_w(const GSERIALIZED * gs) {
  return geom_unary_union(gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geom_union2d_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2) {
  return geom_union2d(gs1, gs2);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * line_interpolate_point_w(const GSERIALIZED * gs, double distance_fraction, int repeat, int spheroid) {
  return line_interpolate_point(gs, distance_fraction, (bool) repeat, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
double line_locate_point_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2, int spheroid) {
  return line_locate_point(gs1, gs2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * line_substring_w(const GSERIALIZED * gs, double origin, double to, int spheroid) {
  return line_substring(gs, origin, to, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
int geo_contains_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2) {
  return (int) geo_contains(gs1, gs2);
}

EMSCRIPTEN_KEEPALIVE
int geo_covers_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2) {
  return (int) geo_covers(gs1, gs2);
}

EMSCRIPTEN_KEEPALIVE
int geo_disjoint_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2, int spheroid) {
  return (int) geo_disjoint(gs1, gs2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
int geo_dwithin_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2, double dist, int spheroid) {
  return (int) geo_dwithin(gs1, gs2, dist, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
int geo_intersects_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2, int spheroid) {
  return (int) geo_intersects(gs1, gs2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
char * geo_relate_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2, size_t * size_out) {
  return geo_relate(gs1, gs2, size_out);
}

EMSCRIPTEN_KEEPALIVE
int geo_relate_pattern_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2, const char * patt) {
  return (int) geo_relate_pattern(gs1, gs2, patt);
}

EMSCRIPTEN_KEEPALIVE
int geo_touches_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2) {
  return (int) geo_touches(gs1, gs2);
}

EMSCRIPTEN_KEEPALIVE
STBox * geo_stboxes_w(const GSERIALIZED * gs, int * count) {
  return geo_stboxes(gs, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * geo_merge_each_n_stboxes_w(const GSERIALIZED * gs, int elem_count, int * count) {
  return geo_merge_each_n_stboxes(gs, elem_count, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * geo_merge_n_stboxes_w(const GSERIALIZED * gs, int box_count, int * count) {
  return geo_merge_n_stboxes(gs, box_count, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * geo_merge_query_stboxes_w(const GSERIALIZED * gs, const STBox * query, int * count) {
  return geo_merge_query_stboxes(gs, query, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * geo_split_each_n_stboxes_w(const GSERIALIZED * gs, int elem_count, int * count) {
  return geo_split_each_n_stboxes(gs, elem_count, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * geo_split_n_stboxes_w(const GSERIALIZED * gs, int box_count, int * count) {
  return geo_split_n_stboxes(gs, box_count, count);
}

EMSCRIPTEN_KEEPALIVE
double geo_distance_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2, int spheroid) {
  return geo_distance(gs1, gs2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
double geo_max_distance_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2) {
  return geo_max_distance(gs1, gs2);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geo_shortestline_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2, int spheroid) {
  return geo_shortestline(gs1, gs2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
int geo_equals_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2) {
  return geo_equals(gs1, gs2);
}

EMSCRIPTEN_KEEPALIVE
int geo_same_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2) {
  return (int) geo_same(gs1, gs2);
}

EMSCRIPTEN_KEEPALIVE
Set * geogset_in_w(const char * str) {
  return geogset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * geomset_in_w(const char * str) {
  return geomset_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * spatialset_as_text_w(const Set * set, int maxdd, size_t * size_out) {
  return spatialset_as_text(set, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * spatialset_as_ewkb_w(const Set * s, uint8 variant, size_t * size_out) {
  return spatialset_as_ewkb(s, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * spatialset_as_ewkt_w(const Set * set, int maxdd, size_t * size_out) {
  return spatialset_as_ewkt(set, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * spatialset_as_hexewkb_w(const Set * s, uint8 variant, size_t * size_out) {
  return spatialset_as_hexewkb(s, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
Set * geoset_make_w(GSERIALIZED ** values, int count) {
  return geoset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Set * geo_to_set_w(const GSERIALIZED * gs) {
  return geo_to_set(gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geoset_to_geo_w(const Set * s) {
  return geoset_to_geo(s);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * spatialset_to_geom_w(const Set * s) {
  return spatialset_to_geom(s);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * spatialset_to_geog_w(const Set * s) {
  return spatialset_to_geog(s);
}

EMSCRIPTEN_KEEPALIVE
Set * geomset_to_geogset_w(const Set * s) {
  return geomset_to_geogset(s);
}

EMSCRIPTEN_KEEPALIVE
Set * geogset_to_geomset_w(const Set * s) {
  return geogset_to_geomset(s);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geoset_end_value_w(const Set * s) {
  return geoset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * geoset_start_value_w(const Set * s) {
  return geoset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int geoset_value_n_w(const Set * s, int n, GSERIALIZED * *_out) {
  GSERIALIZED * r;
  if (!geoset_value_n(s, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED ** geoset_values_w(const Set * s, int * count) {
  return geoset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
int contained_geo_set_w(const GSERIALIZED * gs, const Set * s) {
  return (int) contained_geo_set(gs, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_geo_w(const Set * s, GSERIALIZED * gs) {
  return (int) contains_set_geo(s, gs);
}

EMSCRIPTEN_KEEPALIVE
Set * geo_union_transfn_w(Set * state, const GSERIALIZED * gs) {
  return geo_union_transfn(state, gs);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_geo_set_w(const GSERIALIZED * gs, const Set * s) {
  return intersection_geo_set(gs, s);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_geo_w(const Set * s, const GSERIALIZED * gs) {
  return intersection_set_geo(s, gs);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_geo_set_w(const GSERIALIZED * gs, const Set * s) {
  return minus_geo_set(gs, s);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_geo_w(const Set * s, const GSERIALIZED * gs) {
  return minus_set_geo(s, gs);
}

EMSCRIPTEN_KEEPALIVE
Set * union_geo_set_w(const GSERIALIZED * gs, const Set * s) {
  return union_geo_set(gs, s);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_geo_w(const Set * s, const GSERIALIZED * gs) {
  return union_set_geo(s, gs);
}

EMSCRIPTEN_KEEPALIVE
double distance_geoset_geoset_w(const Set * s1, const Set * s2, int spheroid) {
  return distance_geoset_geoset(s1, s2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
double distance_set_geo_w(const Set * s, const GSERIALIZED * gs, int spheroid) {
  return distance_set_geo(s, gs, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
Set * spatialset_set_srid_w(const Set * s, int32 srid) {
  return spatialset_set_srid(s, srid);
}

EMSCRIPTEN_KEEPALIVE
int32 spatialset_srid_w(const Set * s) {
  return spatialset_srid(s);
}

EMSCRIPTEN_KEEPALIVE
Set * spatialset_transform_w(const Set * s, int32 srid) {
  return spatialset_transform(s, srid);
}

EMSCRIPTEN_KEEPALIVE
Set * spatialset_transform_pipeline_w(const Set * s, const char * pipelinestr, int32 srid, int is_forward) {
  return spatialset_transform_pipeline(s, pipelinestr, srid, (bool) is_forward);
}

EMSCRIPTEN_KEEPALIVE
uint8 * stbox_as_ewkb_w(const STBox * bbox, uint8 variant, size_t * size_out) {
  return stbox_as_ewkb(bbox, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * stbox_as_hexewkb_w(const STBox * bbox, uint8 variant, size_t * size_out) {
  return stbox_as_hexewkb(bbox, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * stbox_as_hexwkb_w(const STBox * bbox, uint8 variant, size_t * size_out) {
  return stbox_as_hexwkb(bbox, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * stbox_as_text_w(const STBox * bbox, int maxdd, size_t * size_out) {
  return stbox_as_text(bbox, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * stbox_as_wkb_w(const STBox * bbox, uint8 variant, size_t * size_out) {
  return stbox_as_wkb(bbox, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_from_hexwkb_w(const char * hexwkb) {
  return stbox_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_from_wkb_w(const uint8 * wkb, size_t size) {
  return stbox_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_in_w(const char * str) {
  return stbox_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * stbox_out_w(const STBox * bbox, int maxdd, size_t * size_out) {
  return stbox_out(bbox, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
STBox * geo_timestamptz_to_stbox_w(const GSERIALIZED * gs, long long t) {
  return geo_timestamptz_to_stbox(gs, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
STBox * geo_tstzspan_to_stbox_w(const GSERIALIZED * gs, const Span * s) {
  return geo_tstzspan_to_stbox(gs, s);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_copy_w(const STBox * bbox) {
  return stbox_copy(bbox);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_make_w(int hasx, int hasz, int geodetic, int32 srid, double xmin, double xmax, double ymin, double ymax, double zmin, double zmax, const Span * s) {
  return stbox_make((bool) hasx, (bool) hasz, (bool) geodetic, srid, xmin, xmax, ymin, ymax, zmin, zmax, s);
}

EMSCRIPTEN_KEEPALIVE
STBox * geo_to_stbox_w(const GSERIALIZED * gs) {
  return geo_to_stbox(gs);
}

EMSCRIPTEN_KEEPALIVE
STBox * spatialset_to_stbox_w(const Set * s) {
  return spatialset_to_stbox(s);
}

EMSCRIPTEN_KEEPALIVE
BOX3D * stbox_to_box3d_w(const STBox * bbox) {
  return stbox_to_box3d(bbox);
}

EMSCRIPTEN_KEEPALIVE
GBOX * stbox_to_gbox_w(const STBox * bbox) {
  return stbox_to_gbox(bbox);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * stbox_to_geo_w(const STBox * bbox) {
  return stbox_to_geo(bbox);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * stbox_to_geom_w(const STBox * bbox) {
  return stbox_to_geom(bbox);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * stbox_to_geog_w(const STBox * bbox) {
  return stbox_to_geog(bbox);
}

EMSCRIPTEN_KEEPALIVE
Span * stbox_to_tstzspan_w(const STBox * bbox) {
  return stbox_to_tstzspan(bbox);
}

EMSCRIPTEN_KEEPALIVE
STBox * timestamptz_to_stbox_w(long long t) {
  return timestamptz_to_stbox((TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
STBox * tstzset_to_stbox_w(const Set * s) {
  return tstzset_to_stbox(s);
}

EMSCRIPTEN_KEEPALIVE
STBox * tstzspan_to_stbox_w(const Span * s) {
  return tstzspan_to_stbox(s);
}

EMSCRIPTEN_KEEPALIVE
STBox * tstzspanset_to_stbox_w(const SpanSet * ss) {
  return tstzspanset_to_stbox(ss);
}

EMSCRIPTEN_KEEPALIVE
double stbox_area_w(const STBox * bbox, int spheroid) {
  return stbox_area(bbox, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
uint32 stbox_hash_w(const STBox * bbox) {
  return stbox_hash(bbox);
}

EMSCRIPTEN_KEEPALIVE
uint64 stbox_hash_extended_w(const STBox * bbox, uint64 seed) {
  return stbox_hash_extended(bbox, seed);
}

EMSCRIPTEN_KEEPALIVE
int stbox_hast_w(const STBox * bbox) {
  return (int) stbox_hast(bbox);
}

EMSCRIPTEN_KEEPALIVE
int stbox_hasx_w(const STBox * bbox) {
  return (int) stbox_hasx(bbox);
}

EMSCRIPTEN_KEEPALIVE
int stbox_hasz_w(const STBox * bbox) {
  return (int) stbox_hasz(bbox);
}

EMSCRIPTEN_KEEPALIVE
int stbox_isgeodetic_w(const STBox * bbox) {
  return (int) stbox_isgeodetic(bbox);
}

EMSCRIPTEN_KEEPALIVE
double stbox_perimeter_w(const STBox * bbox, int spheroid) {
  return stbox_perimeter(bbox, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
int stbox_tmax_w(const STBox * bbox, long long *_out) {
  TimestampTz r;
  if (!stbox_tmax(bbox, &r)) return 0;
  *_out = (long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int stbox_tmax_inc_w(const STBox * bbox, int *_out) {
  bool r;
  if (!stbox_tmax_inc(bbox, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int stbox_tmin_w(const STBox * bbox, long long *_out) {
  TimestampTz r;
  if (!stbox_tmin(bbox, &r)) return 0;
  *_out = (long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int stbox_tmin_inc_w(const STBox * bbox, int *_out) {
  bool r;
  if (!stbox_tmin_inc(bbox, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
double stbox_volume_w(const STBox * bbox) {
  return stbox_volume(bbox);
}

EMSCRIPTEN_KEEPALIVE
int stbox_xmax_w(const STBox * bbox, double *_out) {
  double r;
  if (!stbox_xmax(bbox, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int stbox_xmin_w(const STBox * bbox, double *_out) {
  double r;
  if (!stbox_xmin(bbox, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int stbox_ymax_w(const STBox * bbox, double *_out) {
  double r;
  if (!stbox_ymax(bbox, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int stbox_ymin_w(const STBox * bbox, double *_out) {
  double r;
  if (!stbox_ymin(bbox, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int stbox_zmax_w(const STBox * bbox, double *_out) {
  double r;
  if (!stbox_zmax(bbox, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int stbox_zmin_w(const STBox * bbox, double *_out) {
  double r;
  if (!stbox_zmin(bbox, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_expand_space_w(const STBox * bbox, double d) {
  return stbox_expand_space(bbox, d);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_expand_time_w(const STBox * bbox, const Interval * interv) {
  return stbox_expand_time(bbox, interv);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_get_space_w(const STBox * bbox) {
  return stbox_get_space(bbox);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_quad_split_w(const STBox * bbox, int * count) {
  return stbox_quad_split(bbox, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_round_w(const STBox * bbox, int maxdd) {
  return stbox_round(bbox, maxdd);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_scale_time_w(const STBox * bbox, const Interval * duration) {
  return stbox_scale_time(bbox, duration);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_shift_scale_time_w(const STBox * bbox, const Interval * shift, const Interval * duration) {
  return stbox_shift_scale_time(bbox, shift, duration);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_shift_time_w(const STBox * bbox, const Interval * shift) {
  return stbox_shift_time(bbox, shift);
}

EMSCRIPTEN_KEEPALIVE
STBox * stboxarr_round_w(const STBox * boxarr, int count, int maxdd) {
  return stboxarr_round(boxarr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_set_srid_w(const STBox * bbox, int32 srid) {
  return stbox_set_srid(bbox, srid);
}

EMSCRIPTEN_KEEPALIVE
int32 stbox_srid_w(const STBox * bbox) {
  return stbox_srid(bbox);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_transform_w(const STBox * bbox, int32 srid) {
  return stbox_transform(bbox, srid);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_transform_pipeline_w(const STBox * bbox, const char * pipelinestr, int32 srid, int is_forward) {
  return stbox_transform_pipeline(bbox, pipelinestr, srid, (bool) is_forward);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) adjacent_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int contained_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) contained_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int contains_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) contains_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) overlaps_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int same_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) same_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int above_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) above_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int after_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) after_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int back_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) back_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int before_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) before_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int below_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) below_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int front_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) front_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int left_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) left_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overabove_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) overabove_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overafter_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) overafter_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overback_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) overback_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) overbefore_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overbelow_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) overbelow_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overfront_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) overfront_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overleft_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) overleft_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overright_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) overright_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int right_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return (int) right_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_stbox_tstzspan_w(const STBox * bbox, const Span * s) {
  return (int) adjacent_stbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tstzspan_stbox_w(const Span * s, const STBox * bbox) {
  return (int) adjacent_tstzspan_stbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contained_stbox_tstzspan_w(const STBox * bbox, const Span * s) {
  return (int) contained_stbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_tstzspan_stbox_w(const Span * s, const STBox * bbox) {
  return (int) contained_tstzspan_stbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contains_stbox_tstzspan_w(const STBox * bbox, const Span * s) {
  return (int) contains_stbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_tstzspan_stbox_w(const Span * s, const STBox * bbox) {
  return (int) contains_tstzspan_stbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_stbox_tstzspan_w(const STBox * bbox, const Span * s) {
  return (int) overlaps_stbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tstzspan_stbox_w(const Span * s, const STBox * bbox) {
  return (int) overlaps_tstzspan_stbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int same_stbox_tstzspan_w(const STBox * bbox, const Span * s) {
  return (int) same_stbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int same_tstzspan_stbox_w(const Span * s, const STBox * bbox) {
  return (int) same_tstzspan_stbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int after_stbox_tstzspan_w(const STBox * bbox, const Span * s) {
  return (int) after_stbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int after_tstzspan_stbox_w(const Span * s, const STBox * bbox) {
  return (int) after_tstzspan_stbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int before_stbox_tstzspan_w(const STBox * bbox, const Span * s) {
  return (int) before_stbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int before_tstzspan_stbox_w(const Span * s, const STBox * bbox) {
  return (int) before_tstzspan_stbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overafter_stbox_tstzspan_w(const STBox * bbox, const Span * s) {
  return (int) overafter_stbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tstzspan_stbox_w(const Span * s, const STBox * bbox) {
  return (int) overafter_tstzspan_stbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_stbox_tstzspan_w(const STBox * bbox, const Span * s) {
  return (int) overbefore_stbox_tstzspan(bbox, s);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tstzspan_stbox_w(const Span * s, const STBox * bbox) {
  return (int) overbefore_tstzspan_stbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_stbox_tstzspanset_w(const STBox * bbox, const SpanSet * ss) {
  return (int) adjacent_stbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tstzspanset_stbox_w(const SpanSet * ss, const STBox * bbox) {
  return (int) adjacent_tstzspanset_stbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contained_stbox_tstzspanset_w(const STBox * bbox, const SpanSet * ss) {
  return (int) contained_stbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int contained_tstzspanset_stbox_w(const SpanSet * ss, const STBox * bbox) {
  return (int) contained_tstzspanset_stbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contains_stbox_tstzspanset_w(const STBox * bbox, const SpanSet * ss) {
  return (int) contains_stbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int contains_tstzspanset_stbox_w(const SpanSet * ss, const STBox * bbox) {
  return (int) contains_tstzspanset_stbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_stbox_tstzspanset_w(const STBox * bbox, const SpanSet * ss) {
  return (int) overlaps_stbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tstzspanset_stbox_w(const SpanSet * ss, const STBox * bbox) {
  return (int) overlaps_tstzspanset_stbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int same_stbox_tstzspanset_w(const STBox * bbox, const SpanSet * ss) {
  return (int) same_stbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int same_tstzspanset_stbox_w(const SpanSet * ss, const STBox * bbox) {
  return (int) same_tstzspanset_stbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int after_stbox_tstzspanset_w(const STBox * bbox, const SpanSet * ss) {
  return (int) after_stbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int after_tstzspanset_stbox_w(const SpanSet * ss, const STBox * bbox) {
  return (int) after_tstzspanset_stbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int before_stbox_tstzspanset_w(const STBox * bbox, const SpanSet * ss) {
  return (int) before_stbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int before_tstzspanset_stbox_w(const SpanSet * ss, const STBox * bbox) {
  return (int) before_tstzspanset_stbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overafter_stbox_tstzspanset_w(const STBox * bbox, const SpanSet * ss) {
  return (int) overafter_stbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tstzspanset_stbox_w(const SpanSet * ss, const STBox * bbox) {
  return (int) overafter_tstzspanset_stbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_stbox_tstzspanset_w(const STBox * bbox, const SpanSet * ss) {
  return (int) overbefore_stbox_tstzspanset(bbox, ss);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tstzspanset_stbox_w(const SpanSet * ss, const STBox * bbox) {
  return (int) overbefore_tstzspanset_stbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
STBox * union_stbox_stbox_w(const STBox * box1, const STBox * box2, int strict) {
  return union_stbox_stbox(box1, box2, (bool) strict);
}

EMSCRIPTEN_KEEPALIVE
STBox * intersection_stbox_stbox_w(const STBox * box1, const STBox * box2) {
  return intersection_stbox_stbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int stbox_cmp_w(const STBox * box1, const STBox * box2) {
  return stbox_cmp(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int stbox_eq_w(const STBox * box1, const STBox * box2) {
  return (int) stbox_eq(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int stbox_ge_w(const STBox * box1, const STBox * box2) {
  return (int) stbox_ge(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int stbox_gt_w(const STBox * box1, const STBox * box2) {
  return (int) stbox_gt(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int stbox_le_w(const STBox * box1, const STBox * box2) {
  return (int) stbox_le(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int stbox_lt_w(const STBox * box1, const STBox * box2) {
  return (int) stbox_lt(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int stbox_ne_w(const STBox * box1, const STBox * box2) {
  return (int) stbox_ne(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
uint8 * stbox_sortkey_w(const STBox * bbox, size_t * size) {
  return stbox_sortkey(bbox, size);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeogpoint_from_mfjson_w(const char * str) {
  return tgeogpoint_from_mfjson(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeogpoint_in_w(const char * str) {
  return tgeogpoint_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeography_from_mfjson_w(const char * mfjson) {
  return tgeography_from_mfjson(mfjson);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeography_in_w(const char * str) {
  return tgeography_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeometry_from_mfjson_w(const char * str) {
  return tgeometry_from_mfjson(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeometry_in_w(const char * str) {
  return tgeometry_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeompoint_from_mfjson_w(const char * str) {
  return tgeompoint_from_mfjson(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeompoint_in_w(const char * str) {
  return tgeompoint_in(str);
}

EMSCRIPTEN_KEEPALIVE
uint8 * tspatial_as_ewkb_w(const Temporal * temp, uint8 variant, size_t * size_out) {
  return tspatial_as_ewkb(temp, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * tspatial_as_ewkt_w(const Temporal * temp, int maxdd, size_t * size_out) {
  return tspatial_as_ewkt(temp, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * tspatial_as_hexewkb_w(const Temporal * temp, uint8 variant, size_t * size_out) {
  return tspatial_as_hexewkb(temp, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * tspatial_as_text_w(const Temporal * temp, int maxdd, size_t * size_out) {
  return tspatial_as_text(temp, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char ** tspatialarr_as_ewkt_w(const Temporal ** temparr, int count, int maxdd) {
  return tspatialarr_as_ewkt(temparr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
char ** tspatialarr_as_text_w(const Temporal ** temparr, int count, int maxdd) {
  return tspatialarr_as_text(temparr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_from_base_temp_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tgeo_from_base_temp(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tgeoinst_make_w(const GSERIALIZED * gs, long long t) {
  return tgeoinst_make(gs, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tgeoseq_from_base_tstzset_w(const GSERIALIZED * gs, const Set * s) {
  return tgeoseq_from_base_tstzset(gs, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tgeoseq_from_base_tstzspan_w(const GSERIALIZED * gs, const Span * s, interpType interp) {
  return tgeoseq_from_base_tstzspan(gs, s, interp);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tgeoseqset_from_base_tstzspanset_w(const GSERIALIZED * gs, const SpanSet * ss, interpType interp) {
  return tgeoseqset_from_base_tstzspanset(gs, ss, interp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpoint_from_base_temp_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tpoint_from_base_temp(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tpointinst_make_w(const GSERIALIZED * gs, long long t) {
  return tpointinst_make(gs, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tpointseq_from_base_tstzset_w(const GSERIALIZED * gs, const Set * s) {
  return tpointseq_from_base_tstzset(gs, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tpointseq_from_base_tstzspan_w(const GSERIALIZED * gs, const Span * s, interpType interp) {
  return tpointseq_from_base_tstzspan(gs, s, interp);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tpointseq_make_coords_w(const double * xcoords, const double * ycoords, const double * zcoords, const TimestampTz * times, int count, int32 srid, int geodetic, int lower_inc, int upper_inc, interpType interp, int normalize) {
  return tpointseq_make_coords(xcoords, ycoords, zcoords, times, count, srid, (bool) geodetic, (bool) lower_inc, (bool) upper_inc, interp, (bool) normalize);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tpointseqset_from_base_tstzspanset_w(const GSERIALIZED * gs, const SpanSet * ss, interpType interp) {
  return tpointseqset_from_base_tstzspanset(gs, ss, interp);
}

EMSCRIPTEN_KEEPALIVE
STBox * box3d_to_stbox_w(const BOX3D * bbox) {
  return box3d_to_stbox(bbox);
}

EMSCRIPTEN_KEEPALIVE
STBox * gbox_to_stbox_w(const GBOX * bbox) {
  return gbox_to_stbox(bbox);
}

EMSCRIPTEN_KEEPALIVE
Temporal * geomeas_to_tpoint_w(const GSERIALIZED * gs) {
  return geomeas_to_tpoint(gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeogpoint_to_tgeography_w(const Temporal * temp) {
  return tgeogpoint_to_tgeography(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeography_to_tgeogpoint_w(const Temporal * temp) {
  return tgeography_to_tgeogpoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeography_to_tgeometry_w(const Temporal * temp) {
  return tgeography_to_tgeometry(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeometry_to_tgeography_w(const Temporal * temp) {
  return tgeometry_to_tgeography(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeogpoint_to_tgeompoint_w(const Temporal * temp) {
  return tgeogpoint_to_tgeompoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeompoint_to_tgeogpoint_w(const Temporal * temp) {
  return tgeompoint_to_tgeogpoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeometry_to_tgeompoint_w(const Temporal * temp) {
  return tgeometry_to_tgeompoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeompoint_to_tgeometry_w(const Temporal * temp) {
  return tgeompoint_to_tgeometry(temp);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tpoint_as_mvtgeom_w(const Temporal * temp, const STBox * bounds, int32 extent, int32 buffer, int clip_geom, int syncdist, int64 ** timesarr, int * count) {
  return tpoint_as_mvtgeom(temp, bounds, extent, buffer, (bool) clip_geom, (bool) syncdist, timesarr, count);
}

EMSCRIPTEN_KEEPALIVE
int tpoint_tfloat_to_geomeas_w(const Temporal * tpoint, const Temporal * measure, int segmentize, GSERIALIZED * *_out) {
  GSERIALIZED * r;
  if (!tpoint_tfloat_to_geomeas(tpoint, measure, (bool) segmentize, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tgeo_to_geomeas_w(const Temporal * temp) {
  return tgeo_to_geomeas(temp);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tpoint_to_geomeas_w(const Temporal * tpoint, int segmentize) {
  return tpoint_to_geomeas(tpoint, (bool) segmentize);
}

EMSCRIPTEN_KEEPALIVE
STBox * tspatial_to_stbox_w(const Temporal * temp) {
  return tspatial_to_stbox(temp);
}

EMSCRIPTEN_KEEPALIVE
int bearing_point_point_w(const GSERIALIZED * gs1, const GSERIALIZED * gs2, double *_out) {
  double r;
  if (!bearing_point_point(gs1, gs2, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Temporal * bearing_point_tpoint_w(const GSERIALIZED * gs, const Temporal * temp) {
  return bearing_point_tpoint(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * bearing_tpoint_point_w(const Temporal * temp, const GSERIALIZED * gs) {
  return bearing_tpoint_point(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * bearing_tpoint_tpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return bearing_tpoint_tpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_centroid_w(const Temporal * temp, int spheroid) {
  return tgeo_centroid(temp, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tgeo_convex_hull_w(const Temporal * temp) {
  return tgeo_convex_hull(temp);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tgeo_end_value_w(const Temporal * temp) {
  return tgeo_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
double tgeo_space_time_volume_w(const Temporal * temp, int spheroid) {
  return tgeo_space_time_volume(temp, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tgeo_start_value_w(const Temporal * temp) {
  return tgeo_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tgeo_traversed_area_w(const Temporal * temp, int unary_union) {
  return tgeo_traversed_area(temp, (bool) unary_union);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tgeo_value_w(const Temporal * temp) {
  return tgeo_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tgeo_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, GSERIALIZED * *_out) {
  GSERIALIZED * r;
  if (!tgeo_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tgeo_value_n_w(const Temporal * temp, int n, GSERIALIZED * *_out) {
  GSERIALIZED * r;
  if (!tgeo_value_n(temp, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED ** tgeo_values_w(const Temporal * temp, int * count) {
  return tgeo_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** tgeo_unnest_w(const Temporal * temp, GSERIALIZED *** values, int * count) {
  return tgeo_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpoint_angular_difference_w(const Temporal * temp) {
  return tpoint_angular_difference(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpoint_azimuth_w(const Temporal * temp) {
  return tpoint_azimuth(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpoint_cumulative_length_w(const Temporal * temp, int spheroid) {
  return tpoint_cumulative_length(temp, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
int tpoint_direction_w(const Temporal * temp, double *_out) {
  double r;
  if (!tpoint_direction(temp, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpoint_get_x_w(const Temporal * temp) {
  return tpoint_get_x(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpoint_get_y_w(const Temporal * temp) {
  return tpoint_get_y(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpoint_get_z_w(const Temporal * temp) {
  return tpoint_get_z(temp);
}

EMSCRIPTEN_KEEPALIVE
double * tpoint_coords_w(const Temporal * temp, double ** ycoords, double ** zcoords, TimestampTz ** times, int * count) {
  return tpoint_coords(temp, ycoords, zcoords, times, count);
}

EMSCRIPTEN_KEEPALIVE
int tpoint_is_simple_w(const Temporal * temp) {
  return (int) tpoint_is_simple(temp);
}

EMSCRIPTEN_KEEPALIVE
double tpoint_length_w(const Temporal * temp, int spheroid) {
  return tpoint_length(temp, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpoint_speed_w(const Temporal * temp, int spheroid) {
  return tpoint_speed(temp, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tpoint_trajectory_w(const Temporal * temp, int unary_union) {
  return tpoint_trajectory(temp, (bool) unary_union);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tpoint_twcentroid_w(const Temporal * temp) {
  return tpoint_twcentroid(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_affine_w(const Temporal * temp, double a, double b, double c, double d, double e, double f, double g, double h, double i, double xoff, double yoff, double zoff) {
  return tgeo_affine(temp, a, b, c, d, e, f, g, h, i, xoff, yoff, zoff);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_force2d_w(const Temporal * temp) {
  return tgeo_force2d(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_force3d_w(const Temporal * temp, double zvalue) {
  return tgeo_force3d(temp, zvalue);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_rotate_w(const Temporal * temp, double angle, double x0, double y0) {
  return tgeo_rotate(temp, angle, x0, y0);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_rotate_origin_w(const Temporal * temp, double angle, const GSERIALIZED * origin) {
  return tgeo_rotate_origin(temp, angle, origin);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_rotate_x_w(const Temporal * temp, double angle) {
  return tgeo_rotate_x(temp, angle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_rotate_y_w(const Temporal * temp, double angle) {
  return tgeo_rotate_y(temp, angle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_rotate_z_w(const Temporal * temp, double angle) {
  return tgeo_rotate_z(temp, angle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_scale_w(const Temporal * temp, double xfactor, double yfactor, double zfactor) {
  return tgeo_scale(temp, xfactor, yfactor, zfactor);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_scale_geo_w(const Temporal * temp, const GSERIALIZED * scale) {
  return tgeo_scale_geo(temp, scale);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_scale_geo_origin_w(const Temporal * temp, const GSERIALIZED * scale, const GSERIALIZED * sorigin) {
  return tgeo_scale_geo_origin(temp, scale, sorigin);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_translate_w(const Temporal * temp, double deltax, double deltay, double deltaz) {
  return tgeo_translate(temp, deltax, deltay, deltaz);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_transscale_w(const Temporal * temp, double deltax, double deltay, double xfactor, double yfactor) {
  return tgeo_transscale(temp, deltax, deltay, xfactor, yfactor);
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tpoint_make_simple_w(const Temporal * temp, int * count) {
  return tpoint_make_simple(temp, count);
}

EMSCRIPTEN_KEEPALIVE
int32 tspatial_srid_w(const Temporal * temp) {
  return tspatial_srid(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tspatial_set_srid_w(const Temporal * temp, int32 srid) {
  return tspatial_set_srid(temp, srid);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tspatial_transform_w(const Temporal * temp, int32 srid) {
  return tspatial_transform(temp, srid);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tspatial_transform_pipeline_w(const Temporal * temp, const char * pipelinestr, int32 srid, int is_forward) {
  return tspatial_transform_pipeline(temp, pipelinestr, srid, (bool) is_forward);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_at_geom_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tgeo_at_geom(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_at_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return tgeo_at_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_at_value_w(const Temporal * temp, GSERIALIZED * gs) {
  return tgeo_at_value(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_minus_geom_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tgeo_minus_geom(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_minus_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return tgeo_minus_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeo_minus_value_w(const Temporal * temp, GSERIALIZED * gs) {
  return tgeo_minus_value(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpoint_at_elevation_w(const Temporal * temp, const Span * s) {
  return tpoint_at_elevation(temp, s);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpoint_minus_elevation_w(const Temporal * temp, const Span * s) {
  return tpoint_minus_elevation(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return always_eq_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return always_eq_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return always_eq_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return always_ne_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return always_ne_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ne_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_stbox_tgeo_w(const STBox * bbox, const Temporal * temp) {
  return always_overlaps_stbox_tgeo(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tgeo_stbox_w(const Temporal * temp, const STBox * bbox) {
  return always_overlaps_tgeo_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return always_overlaps_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return ever_eq_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return ever_eq_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_eq_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return ever_ne_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return ever_ne_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ne_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_stbox_tgeo_w(const STBox * bbox, const Temporal * temp) {
  return ever_overlaps_stbox_tgeo(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tgeo_stbox_w(const Temporal * temp, const STBox * bbox) {
  return ever_overlaps_tgeo_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_overlaps_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return teq_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return teq_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tne_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tne_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
STBox * tgeo_stboxes_w(const Temporal * temp, int * count) {
  return tgeo_stboxes(temp, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * tgeo_space_boxes_w(const Temporal * temp, double xsize, double ysize, double zsize, const GSERIALIZED * sorigin, int bitmatrix, int border_inc, int * count) {
  return tgeo_space_boxes(temp, xsize, ysize, zsize, sorigin, (bool) bitmatrix, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * tgeo_time_boxes_w(const Temporal * temp, const Interval * duration, long long torigin, int bitmatrix, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  STBox * _r = tgeo_time_boxes(temp, duration, (TimestampTz) torigin, (bool) bitmatrix, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
STBox * tgeo_space_time_boxes_w(const Temporal * temp, double xsize, double ysize, double zsize, const Interval * duration, const GSERIALIZED * sorigin, long long torigin, int bitmatrix, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  STBox * _r = tgeo_space_time_boxes(temp, xsize, ysize, zsize, duration, sorigin, (TimestampTz) torigin, (bool) bitmatrix, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
STBox * tgeo_merge_each_n_stboxes_w(const Temporal * temp, int elem_count, int * count) {
  return tgeo_merge_each_n_stboxes(temp, elem_count, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * tgeo_merge_n_stboxes_w(const Temporal * temp, int box_count, int * count) {
  return tgeo_merge_n_stboxes(temp, box_count, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * tgeo_merge_query_stboxes_w(const Temporal * temp, const STBox * query, int * count) {
  return tgeo_merge_query_stboxes(temp, query, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * tgeo_split_each_n_stboxes_w(const Temporal * temp, int elem_count, int * count) {
  return tgeo_split_each_n_stboxes(temp, elem_count, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * tgeo_split_n_stboxes_w(const Temporal * temp, int box_count, int * count) {
  return tgeo_split_n_stboxes(temp, box_count, count);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) adjacent_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) adjacent_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) adjacent_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int contained_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) contained_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int contained_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) contained_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contained_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) contained_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int contains_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) contains_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int contains_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) contains_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contains_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) contains_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) overlaps_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) overlaps_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overlaps_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int same_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) same_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int same_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) same_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int same_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) same_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int above_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) above_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int above_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) above_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int above_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) above_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int after_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) after_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int after_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) after_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int after_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) after_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int back_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) back_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int back_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) back_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int back_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) back_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int before_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) before_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int before_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) before_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int before_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) before_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int below_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) below_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int below_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) below_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int below_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) below_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int front_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) front_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int front_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) front_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int front_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) front_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int left_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) left_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int left_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) left_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int left_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) left_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overabove_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) overabove_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overabove_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) overabove_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overabove_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overabove_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overafter_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) overafter_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) overafter_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overafter_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overback_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) overback_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overback_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) overback_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overback_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overback_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) overbefore_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) overbefore_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overbefore_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overbelow_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) overbelow_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overbelow_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) overbelow_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overbelow_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overbelow_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overfront_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) overfront_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overfront_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) overfront_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overfront_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overfront_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overleft_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) overleft_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overleft_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) overleft_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overleft_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overleft_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overright_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) overright_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overright_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) overright_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overright_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overright_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int right_stbox_tspatial_w(const STBox * bbox, const Temporal * temp) {
  return (int) right_stbox_tspatial(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int right_tspatial_stbox_w(const Temporal * temp, const STBox * bbox) {
  return (int) right_tspatial_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int right_tspatial_tspatial_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) right_tspatial_tspatial(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int acontains_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return acontains_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int acontains_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return acontains_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int acontains_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return acontains_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int acovers_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return acovers_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int acovers_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return acovers_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int acovers_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return acovers_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int adisjoint_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return adisjoint_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int adisjoint_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return adisjoint_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int adisjoint_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return adisjoint_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int adwithin_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp, double dist, int spheroid) {
  return adwithin_geo_tgeo(gs, temp, dist, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
int adwithin_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs, double dist, int spheroid) {
  return adwithin_tgeo_geo(temp, gs, dist, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
int adwithin_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2, double dist, int spheroid) {
  return adwithin_tgeo_tgeo(temp1, temp2, dist, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
int aintersects_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return aintersects_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int aintersects_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return aintersects_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int aintersects_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return aintersects_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int atouches_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return atouches_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int atouches_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return atouches_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int atouches_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return atouches_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int atouches_tpoint_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return atouches_tpoint_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int atouches_geo_tpoint_w(const GSERIALIZED * gs, const Temporal * temp) {
  return atouches_geo_tpoint(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int econtains_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return econtains_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int econtains_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return econtains_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int econtains_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return econtains_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ecovers_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return ecovers_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int ecovers_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return ecovers_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int ecovers_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return ecovers_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int edisjoint_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return edisjoint_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int edisjoint_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return edisjoint_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int edisjoint_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return edisjoint_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int edwithin_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp, double dist, int spheroid) {
  return edwithin_geo_tgeo(gs, temp, dist, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
int edwithin_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs, double dist, int spheroid) {
  return edwithin_tgeo_geo(temp, gs, dist, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
int edwithin_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2, double dist, int spheroid) {
  return edwithin_tgeo_tgeo(temp1, temp2, dist, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
int eintersects_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return eintersects_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int eintersects_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return eintersects_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int eintersects_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return eintersects_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int etouches_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return etouches_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int etouches_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return etouches_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int etouches_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return etouches_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int etouches_tpoint_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return etouches_tpoint_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int etouches_geo_tpoint_w(const GSERIALIZED * gs, const Temporal * temp) {
  return etouches_geo_tpoint(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcontains_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tcontains_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcontains_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tcontains_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcontains_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return tcontains_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcovers_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tcovers_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcovers_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tcovers_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcovers_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return tcovers_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdisjoint_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tdisjoint_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdisjoint_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tdisjoint_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdisjoint_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return tdisjoint_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdwithin_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp, double dist, int spheroid) {
  return tdwithin_geo_tgeo(gs, temp, dist, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdwithin_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs, double dist, int spheroid) {
  return tdwithin_tgeo_geo(temp, gs, dist, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdwithin_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2, double dist, int spheroid) {
  return tdwithin_tgeo_tgeo(temp1, temp2, dist, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tintersects_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tintersects_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tintersects_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tintersects_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tintersects_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return tintersects_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttouches_geo_tgeo_w(const GSERIALIZED * gs, const Temporal * temp) {
  return ttouches_geo_tgeo(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttouches_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return ttouches_tgeo_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttouches_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2) {
  return ttouches_tgeo_tgeo(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int * edwithin_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, double dist, int spheroid, int * count) {
  return edwithin_tgeoarr_tgeoarr(arr1, count1, arr2, count2, dist, (bool) spheroid, count);
}

EMSCRIPTEN_KEEPALIVE
int * adwithin_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, double dist, int spheroid, int * count) {
  return adwithin_tgeoarr_tgeoarr(arr1, count1, arr2, count2, dist, (bool) spheroid, count);
}

EMSCRIPTEN_KEEPALIVE
int * eintersects_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count) {
  return eintersects_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count);
}

EMSCRIPTEN_KEEPALIVE
int * aintersects_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count) {
  return aintersects_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count);
}

EMSCRIPTEN_KEEPALIVE
int * etouches_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count) {
  return etouches_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count);
}

EMSCRIPTEN_KEEPALIVE
int * atouches_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count) {
  return atouches_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count);
}

EMSCRIPTEN_KEEPALIVE
int * econtains_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count) {
  return econtains_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count);
}

EMSCRIPTEN_KEEPALIVE
int * acontains_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count) {
  return acontains_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count);
}

EMSCRIPTEN_KEEPALIVE
int * ecovers_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count) {
  return ecovers_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count);
}

EMSCRIPTEN_KEEPALIVE
int * acovers_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count) {
  return acovers_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count);
}

EMSCRIPTEN_KEEPALIVE
int * edisjoint_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count) {
  return edisjoint_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count);
}

EMSCRIPTEN_KEEPALIVE
int * adisjoint_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count) {
  return adisjoint_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count);
}

EMSCRIPTEN_KEEPALIVE
int * tdwithin_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, double dist, int spheroid, int * count, SpanSet *** periods) {
  return tdwithin_tgeoarr_tgeoarr(arr1, count1, arr2, count2, dist, (bool) spheroid, count, periods);
}

EMSCRIPTEN_KEEPALIVE
int * tintersects_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count, SpanSet *** periods) {
  return tintersects_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count, periods);
}

EMSCRIPTEN_KEEPALIVE
int * ttouches_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count, SpanSet *** periods) {
  return ttouches_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count, periods);
}

EMSCRIPTEN_KEEPALIVE
int * tcontains_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count, SpanSet *** periods) {
  return tcontains_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count, periods);
}

EMSCRIPTEN_KEEPALIVE
int * tcovers_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count, SpanSet *** periods) {
  return tcovers_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count, periods);
}

EMSCRIPTEN_KEEPALIVE
int * tdisjoint_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int * count, SpanSet *** periods) {
  return tdisjoint_tgeoarr_tgeoarr(arr1, count1, arr2, count2, count, periods);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs, int spheroid) {
  return tdistance_tgeo_geo(temp, gs, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2, int spheroid) {
  return tdistance_tgeo_tgeo(temp1, temp2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_tstzspan_stbox_w(const Span * s, const STBox * bbox) {
  return distance_tstzspan_stbox(s, bbox);
}

EMSCRIPTEN_KEEPALIVE
Interval * distance_tstzspanset_stbox_w(const SpanSet * ss, const STBox * bbox) {
  return distance_tstzspanset_stbox(ss, bbox);
}

EMSCRIPTEN_KEEPALIVE
double nad_stbox_geo_w(const STBox * bbox, const GSERIALIZED * gs, int spheroid) {
  return nad_stbox_geo(bbox, gs, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
double nad_stbox_stbox_w(const STBox * box1, const STBox * box2, int spheroid) {
  return nad_stbox_stbox(box1, box2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
double stbox_spatial_distance_w(const STBox * box1, const STBox * box2) {
  return stbox_spatial_distance(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
double nad_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs, int spheroid) {
  return nad_tgeo_geo(temp, gs, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
double nad_tgeo_stbox_w(const Temporal * temp, const STBox * bbox, int spheroid) {
  return nad_tgeo_stbox(temp, bbox, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
double nad_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2, int spheroid) {
  return nad_tgeo_tgeo(temp1, temp2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs, int spheroid) {
  return nai_tgeo_geo(temp, gs, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2, int spheroid) {
  return nai_tgeo_tgeo(temp1, temp2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tgeo_geo_w(const Temporal * temp, const GSERIALIZED * gs, int spheroid) {
  return shortestline_tgeo_geo(temp, gs, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tgeo_tgeo_w(const Temporal * temp1, const Temporal * temp2, int spheroid) {
  return shortestline_tgeo_tgeo(temp1, temp2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
double mindistance_tgeoarr_tgeoarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2, int spheroid) {
  return mindistance_tgeoarr_tgeoarr(arr1, count1, arr2, count2, (bool) spheroid);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tpoint_tcentroid_combinefn_w(SkipList * state1, SkipList * state2) {
  return tpoint_tcentroid_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpoint_tcentroid_finalfn_w(SkipList * state) {
  return tpoint_tcentroid_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tpoint_tcentroid_transfn_w(SkipList * state, const Temporal * temp) {
  return tpoint_tcentroid_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_extent_transfn_w(STBox * state, const STBox * bbox) {
  return stbox_extent_transfn(state, bbox);
}

EMSCRIPTEN_KEEPALIVE
STBox * tspatial_extent_transfn_w(STBox * state, const Temporal * temp) {
  return tspatial_extent_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
NDStats * geo_stats_deserialize_w(const uint8 * bytes, size_t size) {
  return geo_stats_deserialize(bytes, size);
}

EMSCRIPTEN_KEEPALIVE
NDStats * geo_stats_finalfn_w(const StatsState * state) {
  return geo_stats_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
void geo_stats_free_w(NDStats * stats) {
  geo_stats_free(stats);
}

EMSCRIPTEN_KEEPALIVE
STBox * geo_stats_histogram_w(const NDStats * stats, double ** values, int * count) {
  return geo_stats_histogram(stats, values, count);
}

EMSCRIPTEN_KEEPALIVE
double geo_stats_joinsel_w(const NDStats * stats1, MeosOper oper, const NDStats * stats2) {
  return geo_stats_joinsel(stats1, oper, stats2);
}

EMSCRIPTEN_KEEPALIVE
NDStats * geo_stats_make_w(const GSERIALIZED ** geoarr, int count, int nbins) {
  return geo_stats_make(geoarr, count, nbins);
}

EMSCRIPTEN_KEEPALIVE
double geo_stats_sel_w(const NDStats * stats, MeosOper oper, const STBox * bbox) {
  return geo_stats_sel(stats, oper, bbox);
}

EMSCRIPTEN_KEEPALIVE
uint8 * geo_stats_serialize_w(const NDStats * stats, size_t * size_out) {
  return geo_stats_serialize(stats, size_out);
}

EMSCRIPTEN_KEEPALIVE
StatsState * geo_stats_transfn_w(StatsState * state, const GSERIALIZED * gs, int nbins) {
  return geo_stats_transfn(state, gs, nbins);
}

EMSCRIPTEN_KEEPALIVE
NDStats * tspatial_stats_deserialize_w(const uint8 * bytes, size_t size) {
  return tspatial_stats_deserialize(bytes, size);
}

EMSCRIPTEN_KEEPALIVE
NDStats * tspatial_stats_finalfn_w(const StatsState * state) {
  return tspatial_stats_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
void tspatial_stats_free_w(NDStats * stats) {
  tspatial_stats_free(stats);
}

EMSCRIPTEN_KEEPALIVE
STBox * tspatial_stats_histogram_w(const NDStats * stats, double ** values, int * count) {
  return tspatial_stats_histogram(stats, values, count);
}

EMSCRIPTEN_KEEPALIVE
double tspatial_stats_joinsel_w(const NDStats * space1, const TemporalStats * time1, MeosOper oper, const NDStats * space2, const TemporalStats * time2) {
  return tspatial_stats_joinsel(space1, time1, oper, space2, time2);
}

EMSCRIPTEN_KEEPALIVE
NDStats * tspatial_stats_make_w(Temporal ** temparr, int count, int nbins) {
  return tspatial_stats_make(temparr, count, nbins);
}

EMSCRIPTEN_KEEPALIVE
double tspatial_stats_sel_w(const NDStats * space, const TemporalStats * time, MeosOper oper, const STBox * bbox) {
  return tspatial_stats_sel(space, time, oper, bbox);
}

EMSCRIPTEN_KEEPALIVE
uint8 * tspatial_stats_serialize_w(const NDStats * stats, size_t * size_out) {
  return tspatial_stats_serialize(stats, size_out);
}

EMSCRIPTEN_KEEPALIVE
StatsState * tspatial_stats_transfn_w(StatsState * state, const Temporal * temp, int nbins) {
  return tspatial_stats_transfn(state, temp, nbins);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_get_space_tile_w(const GSERIALIZED * point, double xsize, double ysize, double zsize, const GSERIALIZED * sorigin) {
  return stbox_get_space_tile(point, xsize, ysize, zsize, sorigin);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_get_space_time_tile_w(const GSERIALIZED * point, long long t, double xsize, double ysize, double zsize, const Interval * duration, const GSERIALIZED * sorigin, long long torigin, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  STBox * _r = stbox_get_space_time_tile(point, (TimestampTz) t, xsize, ysize, zsize, duration, sorigin, (TimestampTz) torigin, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_get_time_tile_w(long long t, const Interval * duration, long long torigin, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  STBox * _r = stbox_get_time_tile((TimestampTz) t, duration, (TimestampTz) torigin, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_space_tiles_w(const STBox * bounds, double xsize, double ysize, double zsize, const GSERIALIZED * sorigin, int border_inc, int * count) {
  return stbox_space_tiles(bounds, xsize, ysize, zsize, sorigin, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_space_time_tiles_w(const STBox * bounds, double xsize, double ysize, double zsize, const Interval * duration, const GSERIALIZED * sorigin, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  STBox * _r = stbox_space_time_tiles(bounds, xsize, ysize, zsize, duration, sorigin, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
STBox * stbox_time_tiles_w(const STBox * bounds, const Interval * duration, long long torigin, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  STBox * _r = stbox_time_tiles(bounds, duration, (TimestampTz) torigin, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tgeo_space_split_w(const Temporal * temp, double xsize, double ysize, double zsize, const GSERIALIZED * sorigin, int bitmatrix, int border_inc, GSERIALIZED *** space_bins, int * count) {
  return tgeo_space_split(temp, xsize, ysize, zsize, sorigin, (bool) bitmatrix, (bool) border_inc, space_bins, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tgeo_space_time_split_w(const Temporal * temp, double xsize, double ysize, double zsize, const Interval * duration, const GSERIALIZED * sorigin, long long torigin, int bitmatrix, int border_inc, const char * zone, GSERIALIZED *** space_bins, TimestampTz ** time_bins, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  Temporal ** _r = tgeo_space_time_split(temp, xsize, ysize, zsize, duration, sorigin, (TimestampTz) torigin, (bool) bitmatrix, (bool) border_inc, _txt_zone, space_bins, time_bins, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int * geo_cluster_kmeans_w(const GSERIALIZED ** geoms, uint32 ngeoms, uint32 k, int * count) {
  return geo_cluster_kmeans(geoms, ngeoms, k, count);
}

EMSCRIPTEN_KEEPALIVE
uint32 * geo_cluster_dbscan_w(const GSERIALIZED ** geoms, uint32 ngeoms, double tolerance, int minpoints, int * count) {
  return geo_cluster_dbscan(geoms, ngeoms, tolerance, minpoints, count);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED ** geo_cluster_intersecting_w(const GSERIALIZED ** geoms, uint32 ngeoms, int * count) {
  return geo_cluster_intersecting(geoms, ngeoms, count);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED ** geo_cluster_within_w(const GSERIALIZED ** geoms, uint32 ngeoms, double tolerance, int * count) {
  return geo_cluster_within(geoms, ngeoms, tolerance, count);
}


/* === meos_cbuffer.h === */

EMSCRIPTEN_KEEPALIVE
uint8 * cbuffer_as_ewkb_w(const Cbuffer * cb, uint8 variant, size_t * size_out) {
  return cbuffer_as_ewkb(cb, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * cbuffer_as_ewkt_w(const Cbuffer * cb, int maxdd, size_t * size_out) {
  return cbuffer_as_ewkt(cb, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * cbuffer_as_hexewkb_w(const Cbuffer * cb, uint8 variant, size_t * size_out) {
  return cbuffer_as_hexewkb(cb, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * cbuffer_as_hexwkb_w(const Cbuffer * cb, uint8 variant, size_t * size_out) {
  return cbuffer_as_hexwkb(cb, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * cbuffer_as_text_w(const Cbuffer * cb, int maxdd, size_t * size_out) {
  return cbuffer_as_text(cb, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char ** cbufferarr_as_ewkt_w(const Cbuffer ** cbarr, int count, int maxdd) {
  return cbufferarr_as_ewkt(cbarr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
char ** cbufferarr_as_text_w(const Cbuffer ** cbarr, int count, int maxdd) {
  return cbufferarr_as_text(cbarr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
uint8 * cbuffer_as_wkb_w(const Cbuffer * cb, uint8 variant, size_t * size_out) {
  return cbuffer_as_wkb(cb, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * cbuffer_from_hexwkb_w(const char * hexwkb) {
  return cbuffer_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * cbuffer_from_wkb_w(const uint8 * wkb, size_t size) {
  return cbuffer_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * cbuffer_in_w(const char * str) {
  return cbuffer_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * cbuffer_out_w(const Cbuffer * cb, int maxdd, size_t * size_out) {
  return cbuffer_out(cb, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * cbuffer_copy_w(const Cbuffer * cb) {
  return cbuffer_copy(cb);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * cbuffer_make_w(const GSERIALIZED * point, double radius) {
  return cbuffer_make(point, radius);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * cbuffer_to_geom_w(const Cbuffer * cb) {
  return cbuffer_to_geom(cb);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * cbuffer_to_geog_w(const Cbuffer * cb) {
  return cbuffer_to_geog(cb);
}

EMSCRIPTEN_KEEPALIVE
STBox * cbuffer_to_stbox_w(const Cbuffer * cb) {
  return cbuffer_to_stbox(cb);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * cbufferarr_to_geom_w(const Cbuffer ** cbarr, int count) {
  return cbufferarr_to_geom(cbarr, count);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * geom_to_cbuffer_w(const GSERIALIZED * gs) {
  return geom_to_cbuffer(gs);
}

EMSCRIPTEN_KEEPALIVE
uint32 cbuffer_hash_w(const Cbuffer * cb) {
  return cbuffer_hash(cb);
}

EMSCRIPTEN_KEEPALIVE
uint64 cbuffer_hash_extended_w(const Cbuffer * cb, uint64 seed) {
  return cbuffer_hash_extended(cb, seed);
}

EMSCRIPTEN_KEEPALIVE
int cbuffer_mem_size_w(const Cbuffer * cb) {
  return cbuffer_mem_size(cb);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * cbuffer_point_w(const Cbuffer * cb) {
  return cbuffer_point(cb);
}

EMSCRIPTEN_KEEPALIVE
double cbuffer_radius_w(const Cbuffer * cb) {
  return cbuffer_radius(cb);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * cbuffer_round_w(const Cbuffer * cb, int maxdd) {
  return cbuffer_round(cb, maxdd);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer ** cbufferarr_round_w(const Cbuffer ** cbarr, int count, int maxdd) {
  return cbufferarr_round(cbarr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * cbuffer_set_srid_w(const Cbuffer * cb, int32 srid) {
  return cbuffer_set_srid(cb, srid);
}

EMSCRIPTEN_KEEPALIVE
int32 cbuffer_srid_w(const Cbuffer * cb) {
  return cbuffer_srid(cb);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * cbuffer_transform_w(const Cbuffer * cb, int32 srid) {
  return cbuffer_transform(cb, srid);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * cbuffer_transform_pipeline_w(const Cbuffer * cb, const char * pipelinestr, int32 srid, int is_forward) {
  return cbuffer_transform_pipeline(cb, pipelinestr, srid, (bool) is_forward);
}

EMSCRIPTEN_KEEPALIVE
int contains_cbuffer_cbuffer_w(const Cbuffer * cb1, const Cbuffer * cb2) {
  return contains_cbuffer_cbuffer(cb1, cb2);
}

EMSCRIPTEN_KEEPALIVE
int covers_cbuffer_cbuffer_w(const Cbuffer * cb1, const Cbuffer * cb2) {
  return covers_cbuffer_cbuffer(cb1, cb2);
}

EMSCRIPTEN_KEEPALIVE
int disjoint_cbuffer_cbuffer_w(const Cbuffer * cb1, const Cbuffer * cb2) {
  return disjoint_cbuffer_cbuffer(cb1, cb2);
}

EMSCRIPTEN_KEEPALIVE
int dwithin_cbuffer_cbuffer_w(const Cbuffer * cb1, const Cbuffer * cb2, double dist) {
  return dwithin_cbuffer_cbuffer(cb1, cb2, dist);
}

EMSCRIPTEN_KEEPALIVE
int intersects_cbuffer_cbuffer_w(const Cbuffer * cb1, const Cbuffer * cb2) {
  return intersects_cbuffer_cbuffer(cb1, cb2);
}

EMSCRIPTEN_KEEPALIVE
int touches_cbuffer_cbuffer_w(const Cbuffer * cb1, const Cbuffer * cb2) {
  return touches_cbuffer_cbuffer(cb1, cb2);
}

EMSCRIPTEN_KEEPALIVE
STBox * cbuffer_tstzspan_to_stbox_w(const Cbuffer * cb, const Span * s) {
  return cbuffer_tstzspan_to_stbox(cb, s);
}

EMSCRIPTEN_KEEPALIVE
STBox * cbuffer_timestamptz_to_stbox_w(const Cbuffer * cb, long long t) {
  return cbuffer_timestamptz_to_stbox(cb, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
double distance_cbuffer_cbuffer_w(const Cbuffer * cb1, const Cbuffer * cb2) {
  return distance_cbuffer_cbuffer(cb1, cb2);
}

EMSCRIPTEN_KEEPALIVE
double distance_cbuffer_geo_w(const Cbuffer * cb, const GSERIALIZED * gs) {
  return distance_cbuffer_geo(cb, gs);
}

EMSCRIPTEN_KEEPALIVE
double distance_cbuffer_stbox_w(const Cbuffer * cb, const STBox * bbox) {
  return distance_cbuffer_stbox(cb, bbox);
}

EMSCRIPTEN_KEEPALIVE
int cbuffer_cmp_w(const Cbuffer * cb1, const Cbuffer * cb2) {
  return cbuffer_cmp(cb1, cb2);
}

EMSCRIPTEN_KEEPALIVE
int cbuffer_eq_w(const Cbuffer * cb1, const Cbuffer * cb2) {
  return (int) cbuffer_eq(cb1, cb2);
}

EMSCRIPTEN_KEEPALIVE
int cbuffer_ge_w(const Cbuffer * cb1, const Cbuffer * cb2) {
  return (int) cbuffer_ge(cb1, cb2);
}

EMSCRIPTEN_KEEPALIVE
int cbuffer_gt_w(const Cbuffer * cb1, const Cbuffer * cb2) {
  return (int) cbuffer_gt(cb1, cb2);
}

EMSCRIPTEN_KEEPALIVE
int cbuffer_le_w(const Cbuffer * cb1, const Cbuffer * cb2) {
  return (int) cbuffer_le(cb1, cb2);
}

EMSCRIPTEN_KEEPALIVE
int cbuffer_lt_w(const Cbuffer * cb1, const Cbuffer * cb2) {
  return (int) cbuffer_lt(cb1, cb2);
}

EMSCRIPTEN_KEEPALIVE
int cbuffer_ne_w(const Cbuffer * cb1, const Cbuffer * cb2) {
  return (int) cbuffer_ne(cb1, cb2);
}

EMSCRIPTEN_KEEPALIVE
Set * cbufferset_in_w(const char * str) {
  return cbufferset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * cbufferset_make_w(const Cbuffer * values, int count) {
  return cbufferset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Set * cbuffer_to_set_w(const Cbuffer * cb) {
  return cbuffer_to_set(cb);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * cbufferset_end_value_w(const Set * s) {
  return cbufferset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * cbufferset_start_value_w(const Set * s) {
  return cbufferset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int cbufferset_value_n_w(const Set * s, int n, Cbuffer * *_out) {
  Cbuffer * r;
  if (!cbufferset_value_n(s, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Cbuffer ** cbufferset_values_w(const Set * s, int * count) {
  return cbufferset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
Set * cbuffer_union_transfn_w(Set * state, const Cbuffer * cb) {
  return cbuffer_union_transfn(state, cb);
}

EMSCRIPTEN_KEEPALIVE
int contained_cbuffer_set_w(const Cbuffer * cb, const Set * s) {
  return (int) contained_cbuffer_set(cb, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_cbuffer_w(const Set * s, Cbuffer * cb) {
  return (int) contains_set_cbuffer(s, cb);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_cbuffer_set_w(const Cbuffer * cb, const Set * s) {
  return intersection_cbuffer_set(cb, s);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_cbuffer_w(const Set * s, const Cbuffer * cb) {
  return intersection_set_cbuffer(s, cb);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_cbuffer_set_w(const Cbuffer * cb, const Set * s) {
  return minus_cbuffer_set(cb, s);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_cbuffer_w(const Set * s, const Cbuffer * cb) {
  return minus_set_cbuffer(s, cb);
}

EMSCRIPTEN_KEEPALIVE
Set * union_cbuffer_set_w(const Cbuffer * cb, const Set * s) {
  return union_cbuffer_set(cb, s);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_cbuffer_w(const Set * s, const Cbuffer * cb) {
  return union_set_cbuffer(s, cb);
}

EMSCRIPTEN_KEEPALIVE
double distance_set_cbuffer_w(const Set * s, const Cbuffer * cb) {
  return distance_set_cbuffer(s, cb);
}

EMSCRIPTEN_KEEPALIVE
double distance_cbufferset_cbufferset_w(const Set * s1, const Set * s2) {
  return distance_cbufferset_cbufferset(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_in_w(const char * str) {
  return tcbuffer_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_from_mfjson_w(const char * mfjson) {
  return tcbuffer_from_mfjson(mfjson);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tcbufferinst_make_w(const Cbuffer * cb, long long t) {
  return tcbufferinst_make(cb, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_make_w(const Temporal * tpoint, const Temporal * tfloat) {
  return tcbuffer_make(tpoint, tfloat);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_from_base_temp_w(const Cbuffer * cb, const Temporal * temp) {
  return tcbuffer_from_base_temp(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tcbufferseq_from_base_tstzset_w(const Cbuffer * cb, const Set * s) {
  return tcbufferseq_from_base_tstzset(cb, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tcbufferseq_from_base_tstzspan_w(const Cbuffer * cb, const Span * s, interpType interp) {
  return tcbufferseq_from_base_tstzspan(cb, s, interp);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tcbufferseqset_from_base_tstzspanset_w(const Cbuffer * cb, const SpanSet * ss, interpType interp) {
  return tcbufferseqset_from_base_tstzspanset(cb, ss, interp);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * tcbuffer_end_value_w(const Temporal * temp) {
  return tcbuffer_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
Set * tcbuffer_points_w(const Temporal * temp) {
  return tcbuffer_points(temp);
}

EMSCRIPTEN_KEEPALIVE
Set * tcbuffer_radius_w(const Temporal * temp) {
  return tcbuffer_radius(temp);
}

EMSCRIPTEN_KEEPALIVE
double tcbuffer_space_time_volume_w(const Temporal * temp) {
  return tcbuffer_space_time_volume(temp);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tcbuffer_traversed_area_w(const Temporal * temp, int unary_union) {
  return tcbuffer_traversed_area(temp, (bool) unary_union);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tcbuffer_convex_hull_w(const Temporal * temp) {
  return tcbuffer_convex_hull(temp);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * tcbuffer_start_value_w(const Temporal * temp) {
  return tcbuffer_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
Cbuffer * tcbuffer_value_w(const Temporal * temp) {
  return tcbuffer_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tcbuffer_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, Cbuffer * *_out) {
  Cbuffer * r;
  if (!tcbuffer_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tcbuffer_value_n_w(const Temporal * temp, int n, Cbuffer * *_out) {
  Cbuffer * r;
  if (!tcbuffer_value_n(temp, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Cbuffer ** tcbuffer_values_w(const Temporal * temp, int * count) {
  return tcbuffer_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** tcbuffer_unnest_w(const Temporal * temp, Cbuffer *** values, int * count) {
  return tcbuffer_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_to_tfloat_w(const Temporal * temp) {
  return tcbuffer_to_tfloat(temp);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tcbuffer_to_geomeas_w(const Temporal * temp) {
  return tcbuffer_to_geomeas(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_to_tgeompoint_w(const Temporal * temp) {
  return tcbuffer_to_tgeompoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_to_tgeogpoint_w(const Temporal * temp) {
  return tcbuffer_to_tgeogpoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeometry_to_tcbuffer_w(const Temporal * temp) {
  return tgeometry_to_tcbuffer(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_expand_w(const Temporal * temp, double dist) {
  return tcbuffer_expand(temp, dist);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_rotate_w(const Temporal * temp, double angle, double x0, double y0) {
  return tcbuffer_rotate(temp, angle, x0, y0);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_rotate_z_w(const Temporal * temp, double angle) {
  return tcbuffer_rotate_z(temp, angle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_translate_w(const Temporal * temp, double deltax, double deltay) {
  return tcbuffer_translate(temp, deltax, deltay);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_at_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return tcbuffer_at_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_at_geom_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tcbuffer_at_geom(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_at_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return tcbuffer_at_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_minus_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return tcbuffer_minus_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_minus_geom_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tcbuffer_minus_geom(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcbuffer_minus_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return tcbuffer_minus_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return tdistance_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tdistance_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return tdistance_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
double nad_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return nad_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
double nad_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return nad_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
double nad_tcbuffer_stbox_w(const Temporal * temp, const STBox * bbox) {
  return nad_tcbuffer_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
double nad_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return nad_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
double mindistance_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2, double threshold) {
  return mindistance_tcbuffer_tcbuffer(temp1, temp2, threshold);
}

EMSCRIPTEN_KEEPALIVE
double mindistance_tcbufferarr_tcbufferarr_w(const Temporal ** arr1, int count1, const Temporal ** arr2, int count2) {
  return mindistance_tcbufferarr_tcbufferarr(arr1, count1, arr2, count2);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return nai_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return nai_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return nai_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return shortestline_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return shortestline_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return shortestline_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return always_eq_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return always_eq_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return always_eq_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return always_ne_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return always_ne_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ne_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_stbox_tcbuffer_w(const STBox * bbox, const Temporal * temp) {
  return always_overlaps_stbox_tcbuffer(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tcbuffer_stbox_w(const Temporal * temp, const STBox * bbox) {
  return always_overlaps_tcbuffer_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return always_overlaps_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return ever_eq_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return ever_eq_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_eq_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return ever_ne_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return ever_ne_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ne_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_stbox_tcbuffer_w(const STBox * bbox, const Temporal * temp) {
  return ever_overlaps_stbox_tcbuffer(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tcbuffer_stbox_w(const Temporal * temp, const STBox * bbox) {
  return ever_overlaps_tcbuffer_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_overlaps_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return teq_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return teq_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return tne_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return tne_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int acontains_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return acontains_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int acontains_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return acontains_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int acontains_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return acontains_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int acontains_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return acontains_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int acontains_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return acontains_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int acovers_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return acovers_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int acovers_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return acovers_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int acovers_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return acovers_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int acovers_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return acovers_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int acovers_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return acovers_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int adisjoint_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return adisjoint_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int adisjoint_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return adisjoint_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int adisjoint_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return adisjoint_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int adisjoint_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return adisjoint_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int adisjoint_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return adisjoint_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int adwithin_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp, double dist) {
  return adwithin_cbuffer_tcbuffer(cb, temp, dist);
}

EMSCRIPTEN_KEEPALIVE
int adwithin_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp, double dist) {
  return adwithin_geo_tcbuffer(gs, temp, dist);
}

EMSCRIPTEN_KEEPALIVE
int adwithin_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs, double dist) {
  return adwithin_tcbuffer_geo(temp, gs, dist);
}

EMSCRIPTEN_KEEPALIVE
int adwithin_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb, double dist) {
  return adwithin_tcbuffer_cbuffer(temp, cb, dist);
}

EMSCRIPTEN_KEEPALIVE
int adwithin_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2, double dist) {
  return adwithin_tcbuffer_tcbuffer(temp1, temp2, dist);
}

EMSCRIPTEN_KEEPALIVE
int aintersects_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return aintersects_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int aintersects_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return aintersects_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int aintersects_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return aintersects_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int aintersects_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return aintersects_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int aintersects_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return aintersects_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int atouches_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return atouches_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int atouches_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return atouches_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int atouches_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return atouches_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int atouches_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return atouches_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int atouches_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return atouches_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int econtains_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return econtains_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int econtains_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return econtains_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int econtains_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return econtains_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int econtains_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return econtains_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int econtains_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return econtains_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ecovers_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return ecovers_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int ecovers_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return ecovers_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int ecovers_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return ecovers_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int ecovers_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return ecovers_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int ecovers_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return ecovers_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int edisjoint_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return edisjoint_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int edisjoint_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return edisjoint_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int edisjoint_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return edisjoint_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int edisjoint_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return edisjoint_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int edisjoint_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return edisjoint_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int edwithin_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp, double dist) {
  return edwithin_cbuffer_tcbuffer(cb, temp, dist);
}

EMSCRIPTEN_KEEPALIVE
int edwithin_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp, double dist) {
  return edwithin_geo_tcbuffer(gs, temp, dist);
}

EMSCRIPTEN_KEEPALIVE
int edwithin_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs, double dist) {
  return edwithin_tcbuffer_geo(temp, gs, dist);
}

EMSCRIPTEN_KEEPALIVE
int edwithin_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb, double dist) {
  return edwithin_tcbuffer_cbuffer(temp, cb, dist);
}

EMSCRIPTEN_KEEPALIVE
int edwithin_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2, double dist) {
  return edwithin_tcbuffer_tcbuffer(temp1, temp2, dist);
}

EMSCRIPTEN_KEEPALIVE
int eintersects_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return eintersects_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int eintersects_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return eintersects_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int eintersects_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return eintersects_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int eintersects_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return eintersects_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int eintersects_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return eintersects_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int etouches_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return etouches_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
int etouches_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return etouches_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int etouches_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return etouches_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int etouches_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return etouches_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
int etouches_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return etouches_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcontains_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return tcontains_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcontains_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tcontains_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcontains_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tcontains_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcontains_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return tcontains_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcontains_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return tcontains_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcovers_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return tcovers_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcovers_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tcovers_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcovers_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tcovers_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcovers_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return tcovers_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcovers_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return tcovers_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdwithin_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp, double dist) {
  return tdwithin_cbuffer_tcbuffer(cb, temp, dist);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdwithin_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp, double dist) {
  return tdwithin_geo_tcbuffer(gs, temp, dist);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdwithin_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs, double dist) {
  return tdwithin_tcbuffer_geo(temp, gs, dist);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdwithin_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb, double dist) {
  return tdwithin_tcbuffer_cbuffer(temp, cb, dist);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdwithin_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2, double dist) {
  return tdwithin_tcbuffer_tcbuffer(temp1, temp2, dist);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdisjoint_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return tdisjoint_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdisjoint_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tdisjoint_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdisjoint_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tdisjoint_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdisjoint_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return tdisjoint_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdisjoint_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return tdisjoint_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tintersects_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return tintersects_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tintersects_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tintersects_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tintersects_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tintersects_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tintersects_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return tintersects_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tintersects_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return tintersects_tcbuffer_tcbuffer(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttouches_geo_tcbuffer_w(const GSERIALIZED * gs, const Temporal * temp) {
  return ttouches_geo_tcbuffer(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttouches_tcbuffer_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return ttouches_tcbuffer_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttouches_cbuffer_tcbuffer_w(const Cbuffer * cb, const Temporal * temp) {
  return ttouches_cbuffer_tcbuffer(cb, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttouches_tcbuffer_cbuffer_w(const Temporal * temp, const Cbuffer * cb) {
  return ttouches_tcbuffer_cbuffer(temp, cb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttouches_tcbuffer_tcbuffer_w(const Temporal * temp1, const Temporal * temp2) {
  return ttouches_tcbuffer_tcbuffer(temp1, temp2);
}


/* === meos_cellindex.h === */

EMSCRIPTEN_KEEPALIVE
Temporal * tcellindex_get_resolution_w(const Temporal * temp) {
  return tcellindex_get_resolution(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcellindex_is_valid_cell_w(const Temporal * temp) {
  return tcellindex_is_valid_cell(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcellindex_cell_to_parent_w(const Temporal * temp, int32 resolution) {
  return tcellindex_cell_to_parent(temp, resolution);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcellindex_cell_to_point_w(const Temporal * temp) {
  return tcellindex_cell_to_point(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcellindex_cell_to_boundary_w(const Temporal * temp) {
  return tcellindex_cell_to_boundary(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcellindex_cell_area_w(const Temporal * temp) {
  return tcellindex_cell_area(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcellindex_at_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return tcellindex_at_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcellindex_minus_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return tcellindex_minus_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tcellindex_stbox_w(const Temporal * temp, const STBox * bbox) {
  return ever_overlaps_tcellindex_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tcellindex_stbox_w(const Temporal * temp, const STBox * bbox) {
  return always_overlaps_tcellindex_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_stbox_tcellindex_w(const STBox * bbox, const Temporal * temp) {
  return ever_overlaps_stbox_tcellindex(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_stbox_tcellindex_w(const STBox * bbox, const Temporal * temp) {
  return always_overlaps_stbox_tcellindex(bbox, temp);
}


/* === meos_h3.h === */

EMSCRIPTEN_KEEPALIVE
uint64_t h3index_in_w(const char * str) {
  return h3index_in(str);
}

EMSCRIPTEN_KEEPALIVE
uint64_t bigint_to_h3index_w(int64 i) {
  return bigint_to_h3index(i);
}

EMSCRIPTEN_KEEPALIVE
char * h3index_out_w(uint64_t cell, size_t * size_out) {
  return h3index_out(cell, size_out);
}

EMSCRIPTEN_KEEPALIVE
int h3_is_valid_cell_w(uint64_t cell) {
  return (int) h3_is_valid_cell(cell);
}

EMSCRIPTEN_KEEPALIVE
int h3_is_valid_directed_edge_w(uint64_t edge) {
  return (int) h3_is_valid_directed_edge(edge);
}

EMSCRIPTEN_KEEPALIVE
int h3_is_valid_vertex_w(uint64_t vertex) {
  return (int) h3_is_valid_vertex(vertex);
}

EMSCRIPTEN_KEEPALIVE
int h3index_eq_w(uint64_t a, uint64_t b) {
  return (int) h3index_eq(a, b);
}

EMSCRIPTEN_KEEPALIVE
int h3index_ne_w(uint64_t a, uint64_t b) {
  return (int) h3index_ne(a, b);
}

EMSCRIPTEN_KEEPALIVE
int h3index_lt_w(uint64_t a, uint64_t b) {
  return (int) h3index_lt(a, b);
}

EMSCRIPTEN_KEEPALIVE
int h3index_le_w(uint64_t a, uint64_t b) {
  return (int) h3index_le(a, b);
}

EMSCRIPTEN_KEEPALIVE
int h3index_gt_w(uint64_t a, uint64_t b) {
  return (int) h3index_gt(a, b);
}

EMSCRIPTEN_KEEPALIVE
int h3index_ge_w(uint64_t a, uint64_t b) {
  return (int) h3index_ge(a, b);
}

EMSCRIPTEN_KEEPALIVE
int h3index_cmp_w(uint64_t a, uint64_t b) {
  return h3index_cmp(a, b);
}

EMSCRIPTEN_KEEPALIVE
uint32 h3index_hash_w(uint64_t cell) {
  return h3index_hash(cell);
}

EMSCRIPTEN_KEEPALIVE
uint64 h3index_hash_extended_w(uint64_t cell, uint64 seed) {
  return h3index_hash_extended(cell, seed);
}

EMSCRIPTEN_KEEPALIVE
Set * h3_grid_disk_w(uint64_t origin, int k) {
  return h3_grid_disk(origin, k);
}

EMSCRIPTEN_KEEPALIVE
Set * h3_cell_to_children_w(uint64_t origin, int resolution) {
  return h3_cell_to_children(origin, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * h3_compact_cells_w(const Set * cells) {
  return h3_compact_cells(cells);
}

EMSCRIPTEN_KEEPALIVE
Set * h3_uncompact_cells_w(const Set * cells, int resolution) {
  return h3_uncompact_cells(cells, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * h3_grid_ring_w(uint64_t origin, int k) {
  return h3_grid_ring(origin, k);
}

EMSCRIPTEN_KEEPALIVE
Set * h3_grid_path_cells_w(uint64_t start, uint64_t end) {
  return h3_grid_path_cells(start, end);
}

EMSCRIPTEN_KEEPALIVE
Set * h3_origin_to_directed_edges_w(uint64_t origin) {
  return h3_origin_to_directed_edges(origin);
}

EMSCRIPTEN_KEEPALIVE
Set * h3_cell_to_vertexes_w(uint64_t cell) {
  return h3_cell_to_vertexes(cell);
}

EMSCRIPTEN_KEEPALIVE
Set * h3_get_icosahedron_faces_w(uint64_t cell) {
  return h3_get_icosahedron_faces(cell);
}

EMSCRIPTEN_KEEPALIVE
uint64_t h3index_from_wkb_w(const uint8 * wkb, size_t size) {
  return h3index_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
uint64_t h3index_from_hexwkb_w(const char * hexwkb) {
  return h3index_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
uint8 * h3index_as_wkb_w(uint64_t cell, uint8 variant, size_t * size_out) {
  return h3index_as_wkb(cell, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * h3index_as_hexwkb_w(uint64_t cell, uint8 variant, size_t * size_out) {
  return h3index_as_hexwkb(cell, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint32 h3index_get_resolution_w(uint64_t cell) {
  return h3index_get_resolution(cell);
}

EMSCRIPTEN_KEEPALIVE
uint64_t h3index_cell_to_parent_w(uint64_t cell, uint32 resolution) {
  return h3index_cell_to_parent(cell, resolution);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * h3index_cell_to_point_w(uint64_t cell) {
  return h3index_cell_to_point(cell);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * h3index_cell_to_boundary_w(uint64_t cell) {
  return h3index_cell_to_boundary(cell);
}

EMSCRIPTEN_KEEPALIVE
double h3index_cell_area_w(uint64_t cell) {
  return h3index_cell_area(cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_in_w(const char * str) {
  return th3index_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_from_mfjson_w(const char * mfjson) {
  return th3index_from_mfjson(mfjson);
}

EMSCRIPTEN_KEEPALIVE
TInstant * th3indexinst_make_w(uint64_t value, long long t) {
  return th3indexinst_make(value, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_from_base_temp_w(uint64_t value, const Temporal * temp) {
  return th3index_from_base_temp(value, temp);
}

EMSCRIPTEN_KEEPALIVE
TSequence * th3indexseq_from_base_tstzset_w(uint64_t value, const Set * s) {
  return th3indexseq_from_base_tstzset(value, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * th3indexseq_from_base_tstzspan_w(uint64_t value, const Span * s) {
  return th3indexseq_from_base_tstzspan(value, s);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * th3indexseqset_from_base_tstzspanset_w(uint64_t value, const SpanSet * ss) {
  return th3indexseqset_from_base_tstzspanset(value, ss);
}

EMSCRIPTEN_KEEPALIVE
TSequence * th3indexseq_make_w(const uint64_t * values, const TimestampTz * times, int count, int lower_inc, int upper_inc) {
  return th3indexseq_make(values, times, count, (bool) lower_inc, (bool) upper_inc);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * th3indexseqset_make_w(const TSequence ** sequences, int count) {
  return th3indexseqset_make(sequences, count);
}

EMSCRIPTEN_KEEPALIVE
uint64_t th3index_start_value_w(const Temporal * temp) {
  return th3index_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
uint64_t th3index_end_value_w(const Temporal * temp) {
  return th3index_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
uint64_t th3index_value_w(const Temporal * temp) {
  return th3index_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int th3index_value_n_w(const Temporal * temp, int n, unsigned long long *_out) {
  uint64_t r;
  if (!th3index_value_n(temp, n, &r)) return 0;
  *_out = (unsigned long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
uint64_t * th3index_values_w(const Temporal * temp, int * count) {
  return th3index_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** th3index_unnest_w(const Temporal * temp, uint64_t ** values, int * count) {
  return th3index_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
int th3index_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, unsigned long long *_out) {
  uint64_t r;
  if (!th3index_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = (unsigned long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbigint_to_th3index_w(const Temporal * temp) {
  return tbigint_to_th3index(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_to_tbigint_w(const Temporal * temp) {
  return th3index_to_tbigint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_at_value_w(const Temporal * temp, uint64_t cell) {
  return th3index_at_value(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_minus_value_w(const Temporal * temp, uint64_t cell) {
  return th3index_minus_value(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_h3index_th3index_w(uint64_t cell, const Temporal * temp) {
  return ever_eq_h3index_th3index(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_th3index_h3index_w(const Temporal * temp, uint64_t cell) {
  return ever_eq_th3index_h3index(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_h3index_th3index_w(uint64_t cell, const Temporal * temp) {
  return ever_ne_h3index_th3index(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_th3index_h3index_w(const Temporal * temp, uint64_t cell) {
  return ever_ne_th3index_h3index(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_h3index_th3index_w(uint64_t cell, const Temporal * temp) {
  return always_eq_h3index_th3index(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_th3index_h3index_w(const Temporal * temp, uint64_t cell) {
  return always_eq_th3index_h3index(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_h3index_th3index_w(uint64_t cell, const Temporal * temp) {
  return always_ne_h3index_th3index(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_th3index_h3index_w(const Temporal * temp, uint64_t cell) {
  return always_ne_th3index_h3index(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_th3index_th3index_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_eq_th3index_th3index(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_th3index_th3index_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ne_th3index_th3index(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_th3index_th3index_w(const Temporal * temp1, const Temporal * temp2) {
  return always_eq_th3index_th3index(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_th3index_th3index_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ne_th3index_th3index(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_h3index_th3index_w(uint64_t cell, const Temporal * temp) {
  return teq_h3index_th3index(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_th3index_h3index_w(const Temporal * temp, uint64_t cell) {
  return teq_th3index_h3index(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_h3index_th3index_w(uint64_t cell, const Temporal * temp) {
  return tne_h3index_th3index(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_th3index_h3index_w(const Temporal * temp, uint64_t cell) {
  return tne_th3index_h3index(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_get_base_cell_number_w(const Temporal * temp) {
  return th3index_get_base_cell_number(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_is_res_class_iii_w(const Temporal * temp) {
  return th3index_is_res_class_iii(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_is_pentagon_w(const Temporal * temp) {
  return th3index_is_pentagon(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_cell_to_parent_next_w(const Temporal * temp) {
  return th3index_cell_to_parent_next(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_cell_to_center_child_w(const Temporal * temp, int32 resolution) {
  return th3index_cell_to_center_child(temp, resolution);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_cell_to_center_child_next_w(const Temporal * temp) {
  return th3index_cell_to_center_child_next(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_cell_to_child_pos_w(const Temporal * temp, int32 resolution) {
  return th3index_cell_to_child_pos(temp, resolution);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_child_pos_to_cell_w(const Temporal * child_pos, const Temporal * parent, int32 resolution) {
  return th3index_child_pos_to_cell(child_pos, parent, resolution);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeogpoint_to_th3index_w(const Temporal * temp, int32 resolution, int border_inc) {
  return tgeogpoint_to_th3index(temp, resolution, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeompoint_to_th3index_w(const Temporal * temp, int32 resolution, int border_inc) {
  return tgeompoint_to_th3index(temp, resolution, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tgeogpoint_h3index_split_w(const Temporal * temp, int32 resolution, int border_inc, uint64_t ** cells, int * count) {
  return tgeogpoint_h3index_split(temp, resolution, (bool) border_inc, cells, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tgeompoint_h3index_split_w(const Temporal * temp, int32 resolution, int border_inc, uint64_t ** cells, int * count) {
  return tgeompoint_h3index_split(temp, resolution, (bool) border_inc, cells, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_to_tgeogpoint_w(const Temporal * temp) {
  return th3index_to_tgeogpoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_to_tgeompoint_w(const Temporal * temp) {
  return th3index_to_tgeompoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_to_tgeometry_w(const Temporal * temp) {
  return th3index_to_tgeometry(temp);
}

EMSCRIPTEN_KEEPALIVE
Set * h3index_to_set_w(uint64_t cell) {
  return h3index_to_set(cell);
}

EMSCRIPTEN_KEEPALIVE
Set * h3indexset_in_w(const char * str) {
  return h3indexset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * h3indexset_make_w(const uint64_t * values, int count) {
  return h3indexset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
uint64_t h3indexset_end_value_w(const Set * s) {
  return h3indexset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
uint64_t h3indexset_start_value_w(const Set * s) {
  return h3indexset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int h3indexset_value_n_w(const Set * s, int n, unsigned long long *_out) {
  uint64_t r;
  if (!h3indexset_value_n(s, n, &r)) return 0;
  *_out = (unsigned long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
uint64_t * h3indexset_values_w(const Set * s, int * count) {
  return h3indexset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
int contained_h3index_set_w(uint64_t cell, const Set * s) {
  return (int) contained_h3index_set(cell, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_h3index_w(const Set * s, uint64_t cell) {
  return (int) contains_set_h3index(s, cell);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_h3index_set_w(uint64_t cell, const Set * s) {
  return intersection_h3index_set(cell, s);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_h3index_w(const Set * s, uint64_t cell) {
  return intersection_set_h3index(s, cell);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_h3index_set_w(uint64_t cell, const Set * s) {
  return minus_h3index_set(cell, s);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_h3index_w(const Set * s, uint64_t cell) {
  return minus_set_h3index(s, cell);
}

EMSCRIPTEN_KEEPALIVE
Set * union_h3index_set_w(uint64_t cell, const Set * s) {
  return union_h3index_set(cell, s);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_h3index_w(const Set * s, uint64_t cell) {
  return union_set_h3index(s, cell);
}

EMSCRIPTEN_KEEPALIVE
Set * h3index_union_transfn_w(Set * state, uint64_t cell) {
  return h3index_union_transfn(state, cell);
}

EMSCRIPTEN_KEEPALIVE
Set * h3indexset_grid_disk_w(const Set * cells, int k) {
  return h3indexset_grid_disk(cells, k);
}

EMSCRIPTEN_KEEPALIVE
Set * h3indexset_cover_cells_w(const Set * cells, int32 resolution) {
  return h3indexset_cover_cells(cells, resolution);
}

EMSCRIPTEN_KEEPALIVE
uint64_t geo_to_h3index_cell_w(const GSERIALIZED * point, int32 resolution) {
  return geo_to_h3index_cell(point, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * geo_to_h3index_set_w(const GSERIALIZED * gs, int32 resolution) {
  return geo_to_h3index_set(gs, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * h3index_cell_to_cover_w(uint64_t cell, int32 resolution) {
  return h3index_cell_to_cover(cell, resolution);
}

EMSCRIPTEN_KEEPALIVE
STBox * h3index_to_stbox_w(uint64_t cell) {
  return h3index_to_stbox(cell);
}

EMSCRIPTEN_KEEPALIVE
STBox * h3index_timestamptz_to_stbox_w(uint64_t cell, long long t) {
  return h3index_timestamptz_to_stbox(cell, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
STBox * h3index_tstzspan_to_stbox_w(uint64_t cell, const Span * s) {
  return h3index_tstzspan_to_stbox(cell, s);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_h3indexset_th3index_w(const Set * cells, const Temporal * th3idx) {
  return ever_eq_h3indexset_th3index(cells, th3idx);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_h3indexset_th3index_w(const Set * cells, const Temporal * th3idx) {
  return always_eq_h3indexset_th3index(cells, th3idx);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_th3index_h3indexset_w(const Temporal * th3idx, const Set * cells) {
  return ever_eq_th3index_h3indexset(th3idx, cells);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_th3index_h3indexset_w(const Temporal * th3idx, const Set * cells) {
  return always_eq_th3index_h3indexset(th3idx, cells);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_are_neighbor_cells_w(const Temporal * origin, const Temporal * dest) {
  return th3index_are_neighbor_cells(origin, dest);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_cells_to_directed_edge_w(const Temporal * origin, const Temporal * dest) {
  return th3index_cells_to_directed_edge(origin, dest);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_is_valid_directed_edge_w(const Temporal * edge) {
  return th3index_is_valid_directed_edge(edge);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_get_directed_edge_origin_w(const Temporal * edge) {
  return th3index_get_directed_edge_origin(edge);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_get_directed_edge_destination_w(const Temporal * edge) {
  return th3index_get_directed_edge_destination(edge);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_directed_edge_to_boundary_w(const Temporal * edge) {
  return th3index_directed_edge_to_boundary(edge);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_cell_to_vertex_w(const Temporal * temp, int32 vertex_num) {
  return th3index_cell_to_vertex(temp, vertex_num);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_vertex_to_latlng_w(const Temporal * temp) {
  return th3index_vertex_to_latlng(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_is_valid_vertex_w(const Temporal * temp) {
  return th3index_is_valid_vertex(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_grid_distance_w(const Temporal * origin, const Temporal * dest) {
  return th3index_grid_distance(origin, dest);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_cell_to_local_ij_w(const Temporal * origin, const Temporal * cell) {
  return th3index_cell_to_local_ij(origin, cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_local_ij_to_cell_w(const Temporal * origin, const Temporal * coord) {
  return th3index_local_ij_to_cell(origin, coord);
}

EMSCRIPTEN_KEEPALIVE
Temporal * th3index_edge_length_w(const Temporal * temp) {
  return th3index_edge_length(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeogpoint_great_circle_distance_w(const Temporal * a, const Temporal * b) {
  return tgeogpoint_great_circle_distance(a, b);
}


/* === meos_json.h === */

EMSCRIPTEN_KEEPALIVE
char * json_in_w(const char * str) {
  text *_t = json_in(str);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * json_out_w(const char * js, size_t * size_out) {
  text *_txt_js = cstring_to_text(js);
  char * _r = json_out(_txt_js, size_out);
  free(_txt_js);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_from_text_w(const char * txt, int unique_keys) {
  text *_txt_txt = cstring_to_text(txt);
  Jsonb * _r = jsonb_from_text(_txt_txt, (bool) unique_keys);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_in_w(const char * str) {
  return jsonb_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * jsonb_out_w(const Jsonb * jb, size_t * size_out) {
  return jsonb_out(jb, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * json_make_w(text ** keys_vals, int count) {
  text *_t = json_make(keys_vals, count);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * json_make_two_arg_w(text ** keys, text ** values, int count) {
  text *_t = json_make_two_arg(keys, values, count);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_copy_w(const Jsonb * jb) {
  return jsonb_copy(jb);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_make_w(text ** keys_vals, int count) {
  return jsonb_make(keys_vals, count);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_make_two_arg_w(text ** keys, text ** values, int count) {
  return jsonb_make_two_arg(keys, values, count);
}

EMSCRIPTEN_KEEPALIVE
int jsonb_to_bool_w(const Jsonb * jb) {
  return (int) jsonb_to_bool(jb);
}

EMSCRIPTEN_KEEPALIVE
char * jsonb_to_cstring_w(const Jsonb * jb, size_t * size_out) {
  return jsonb_to_cstring(jb, size_out);
}

EMSCRIPTEN_KEEPALIVE
float4 jsonb_to_float4_w(const Jsonb * jb) {
  return jsonb_to_float4(jb);
}

EMSCRIPTEN_KEEPALIVE
float8 jsonb_to_float8_w(const Jsonb * jb) {
  return jsonb_to_float8(jb);
}

EMSCRIPTEN_KEEPALIVE
int16 jsonb_to_int16_w(const Jsonb * jb) {
  return jsonb_to_int16(jb);
}

EMSCRIPTEN_KEEPALIVE
int32 jsonb_to_int32_w(const Jsonb * jb) {
  return jsonb_to_int32(jb);
}

EMSCRIPTEN_KEEPALIVE
int64 jsonb_to_int64_w(const Jsonb * jb) {
  return jsonb_to_int64(jb);
}

EMSCRIPTEN_KEEPALIVE
char * jsonb_to_text_w(const Jsonb * jb) {
  text *_t = jsonb_to_text(jb);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * json_array_element_w(const char * js, int element) {
  text *_txt_js = cstring_to_text(js);
  text *_t = json_array_element(_txt_js, element);
  free(_txt_js);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * json_array_element_text_w(const char * js, int element) {
  text *_txt_js = cstring_to_text(js);
  text *_t = json_array_element_text(_txt_js, element);
  free(_txt_js);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
text ** json_array_elements_w(const char * js, int * count) {
  text *_txt_js = cstring_to_text(js);
  text ** _r = json_array_elements(_txt_js, count);
  free(_txt_js);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
text ** json_array_elements_text_w(const char * js, int * count) {
  text *_txt_js = cstring_to_text(js);
  text ** _r = json_array_elements_text(_txt_js, count);
  free(_txt_js);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int json_array_length_w(const char * js) {
  text *_txt_js = cstring_to_text(js);
  int _r = json_array_length(_txt_js);
  free(_txt_js);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
text ** json_each_w(const char * js, text *** values, int * count) {
  text *_txt_js = cstring_to_text(js);
  text ** _r = json_each(_txt_js, values, count);
  free(_txt_js);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
text ** json_each_text_w(const char * js, text *** values, int * count) {
  text *_txt_js = cstring_to_text(js);
  text ** _r = json_each_text(_txt_js, values, count);
  free(_txt_js);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
char * json_extract_path_w(const char * js, text ** path_elems, int path_len) {
  text *_txt_js = cstring_to_text(js);
  text *_t = json_extract_path(_txt_js, path_elems, path_len);
  free(_txt_js);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * json_extract_path_text_w(const char * js, text ** path_elems, int path_len) {
  text *_txt_js = cstring_to_text(js);
  text *_t = json_extract_path_text(_txt_js, path_elems, path_len);
  free(_txt_js);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * json_object_field_w(const char * js, const char * key) {
  text *_txt_js = cstring_to_text(js);
  text *_txt_key = cstring_to_text(key);
  text *_t = json_object_field(_txt_js, _txt_key);
  free(_txt_js);
  free(_txt_key);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
char * json_object_field_text_w(const char * js, const char * key) {
  text *_txt_js = cstring_to_text(js);
  text *_txt_key = cstring_to_text(key);
  text *_t = json_object_field_text(_txt_js, _txt_key);
  free(_txt_js);
  free(_txt_key);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
text ** json_object_keys_w(const char * js, int * count) {
  text *_txt_js = cstring_to_text(js);
  text ** _r = json_object_keys(_txt_js, count);
  free(_txt_js);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
char * json_typeof_w(const char * js) {
  text *_txt_js = cstring_to_text(js);
  text *_t = json_typeof(_txt_js);
  free(_txt_js);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
int contained_jsonb_jsonb_w(const Jsonb * jb1, const Jsonb * jb2) {
  return (int) contained_jsonb_jsonb(jb1, jb2);
}

EMSCRIPTEN_KEEPALIVE
int contains_jsonb_jsonb_w(const Jsonb * jb1, const Jsonb * jb2) {
  return (int) contains_jsonb_jsonb(jb1, jb2);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_array_element_w(const Jsonb * jb, int element) {
  return jsonb_array_element(jb, element);
}

EMSCRIPTEN_KEEPALIVE
char * jsonb_array_element_text_w(const Jsonb * jb, int element) {
  text *_t = jsonb_array_element_text(jb, element);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
Jsonb ** jsonb_array_elements_w(const Jsonb * jb, int * count) {
  return jsonb_array_elements(jb, count);
}

EMSCRIPTEN_KEEPALIVE
text ** jsonb_array_elements_text_w(const Jsonb * jb, int * count) {
  return jsonb_array_elements_text(jb, count);
}

EMSCRIPTEN_KEEPALIVE
int jsonb_array_length_w(const Jsonb * jb) {
  return jsonb_array_length(jb);
}

EMSCRIPTEN_KEEPALIVE
text ** jsonb_each_w(const Jsonb * jb, Jsonb *** values, int * count) {
  return jsonb_each(jb, values, count);
}

EMSCRIPTEN_KEEPALIVE
text ** jsonb_each_text_w(const Jsonb * jb, text *** values, int * count) {
  return jsonb_each_text(jb, values, count);
}

EMSCRIPTEN_KEEPALIVE
int jsonb_exists_w(const Jsonb * jb, const char * key) {
  text *_txt_key = cstring_to_text(key);
  int _r = (int) jsonb_exists(jb, _txt_key);
  free(_txt_key);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int jsonb_exists_array_w(const Jsonb * jb, text ** keys_elems, int keys_len, int any) {
  return (int) jsonb_exists_array(jb, keys_elems, keys_len, (bool) any);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_extract_path_w(const Jsonb * jb, text ** path_elems, int path_len) {
  return jsonb_extract_path(jb, path_elems, path_len);
}

EMSCRIPTEN_KEEPALIVE
char * jsonb_extract_path_text_w(const Jsonb * jb, text ** path_elems, int path_len) {
  text *_t = jsonb_extract_path_text(jb, path_elems, path_len);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
uint32 jsonb_hash_w(const Jsonb * jb) {
  return jsonb_hash(jb);
}

EMSCRIPTEN_KEEPALIVE
uint64 jsonb_hash_extended_w(const Jsonb * jb, uint64 seed) {
  return jsonb_hash_extended(jb, seed);
}

EMSCRIPTEN_KEEPALIVE
int jsonb_mem_size_w(const Jsonb * jb) {
  return jsonb_mem_size(jb);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_object_field_w(const Jsonb * jb, const char * key) {
  text *_txt_key = cstring_to_text(key);
  Jsonb * _r = jsonb_object_field(jb, _txt_key);
  free(_txt_key);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
char * jsonb_object_field_text_w(const Jsonb * jb, const char * key) {
  text *_txt_key = cstring_to_text(key);
  text *_t = jsonb_object_field_text(jb, _txt_key);
  free(_txt_key);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
text ** jsonb_object_keys_w(const Jsonb * jb, int * count) {
  return jsonb_object_keys(jb, count);
}

EMSCRIPTEN_KEEPALIVE
char * json_strip_nulls_w(const char * js, int strip_in_arrays) {
  text *_txt_js = cstring_to_text(js);
  text *_t = json_strip_nulls(_txt_js, (bool) strip_in_arrays);
  free(_txt_js);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_concat_w(const Jsonb * jb1, const Jsonb * jb2) {
  return jsonb_concat(jb1, jb2);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_delete_w(const Jsonb * jb, const char * key) {
  text *_txt_key = cstring_to_text(key);
  Jsonb * _r = jsonb_delete(jb, _txt_key);
  free(_txt_key);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_delete_array_w(const Jsonb * jb, text ** keys_elems, int keys_len) {
  return jsonb_delete_array(jb, keys_elems, keys_len);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_delete_index_w(const Jsonb * jb, int idx) {
  return jsonb_delete_index(jb, idx);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_delete_path_w(const Jsonb * jb, text ** path_elems, int path_len) {
  return jsonb_delete_path(jb, path_elems, path_len);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_insert_w(const Jsonb * jb, text ** path_elems, int path_len, const Jsonb * newjb, int after) {
  return jsonb_insert(jb, path_elems, path_len, newjb, (bool) after);
}

EMSCRIPTEN_KEEPALIVE
char * jsonb_pretty_w(const Jsonb * jb) {
  text *_t = jsonb_pretty(jb);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_set_w(const Jsonb * jb, text ** path_elems, int path_len, const Jsonb * newjb, int create) {
  return jsonb_set(jb, path_elems, path_len, newjb, (bool) create);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_set_lax_w(const Jsonb * jb, text ** path_elems, int path_len, const Jsonb * newjb, int create, const char * handle_null) {
  text *_txt_handle_null = cstring_to_text(handle_null);
  Jsonb * _r = jsonb_set_lax(jb, path_elems, path_len, newjb, (bool) create, _txt_handle_null);
  free(_txt_handle_null);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_strip_nulls_w(const Jsonb * jb, int strip_in_arrays) {
  return jsonb_strip_nulls(jb, (bool) strip_in_arrays);
}

EMSCRIPTEN_KEEPALIVE
int jsonb_cmp_w(const Jsonb * jb1, const Jsonb * jb2) {
  return jsonb_cmp(jb1, jb2);
}

EMSCRIPTEN_KEEPALIVE
int jsonb_eq_w(const Jsonb * jb1, const Jsonb * jb2) {
  return (int) jsonb_eq(jb1, jb2);
}

EMSCRIPTEN_KEEPALIVE
int jsonb_ge_w(const Jsonb * jb1, const Jsonb * jb2) {
  return (int) jsonb_ge(jb1, jb2);
}

EMSCRIPTEN_KEEPALIVE
int jsonb_gt_w(const Jsonb * jb1, const Jsonb * jb2) {
  return (int) jsonb_gt(jb1, jb2);
}

EMSCRIPTEN_KEEPALIVE
int jsonb_le_w(const Jsonb * jb1, const Jsonb * jb2) {
  return (int) jsonb_le(jb1, jb2);
}

EMSCRIPTEN_KEEPALIVE
int jsonb_lt_w(const Jsonb * jb1, const Jsonb * jb2) {
  return (int) jsonb_lt(jb1, jb2);
}

EMSCRIPTEN_KEEPALIVE
int jsonb_ne_w(const Jsonb * jb1, const Jsonb * jb2) {
  return (int) jsonb_ne(jb1, jb2);
}

EMSCRIPTEN_KEEPALIVE
int jsonb_path_exists_w(const Jsonb * jb, const JsonPath * jp, const Jsonb * vars, int silent, int tz) {
  return jsonb_path_exists(jb, jp, vars, (bool) silent, (bool) tz);
}

EMSCRIPTEN_KEEPALIVE
int jsonb_path_match_w(const Jsonb * jb, const JsonPath * jp, const Jsonb * vars, int silent, int tz) {
  return jsonb_path_match(jb, jp, vars, (bool) silent, (bool) tz);
}

EMSCRIPTEN_KEEPALIVE
Jsonb ** jsonb_path_query_all_w(const Jsonb * jb, const JsonPath * jp, const Jsonb * vars, int silent, int tz, int * count) {
  return jsonb_path_query_all(jb, jp, vars, (bool) silent, (bool) tz, count);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_path_query_array_w(const Jsonb * jb, const JsonPath * jp, const Jsonb * vars, int silent, int tz) {
  return jsonb_path_query_array(jb, jp, vars, (bool) silent, (bool) tz);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonb_path_query_first_w(const Jsonb * jb, const JsonPath * jp, const Jsonb * vars, int silent, int tz) {
  return jsonb_path_query_first(jb, jp, vars, (bool) silent, (bool) tz);
}

EMSCRIPTEN_KEEPALIVE
JsonPath * jsonpath_in_w(const char * str) {
  return jsonpath_in(str);
}

EMSCRIPTEN_KEEPALIVE
JsonPath * jsonpath_copy_w(const JsonPath * jp) {
  return jsonpath_copy(jp);
}

EMSCRIPTEN_KEEPALIVE
int jsonpath_mem_size_w(const JsonPath * jp) {
  return jsonpath_mem_size(jp);
}

EMSCRIPTEN_KEEPALIVE
char * jsonpath_out_w(const JsonPath * jp, size_t * size_out) {
  return jsonpath_out(jp, size_out);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_in_w(const char * str) {
  return jsonbset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_make_w(const Jsonb ** values, int count) {
  return jsonbset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonb_to_set_w(const Jsonb * jb) {
  return jsonb_to_set(jb);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_to_textset_w(const Set * s) {
  return jsonbset_to_textset(s);
}

EMSCRIPTEN_KEEPALIVE
Set * textset_to_jsonbset_w(const Set * s) {
  return textset_to_jsonbset(s);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonbset_end_value_w(const Set * s) {
  return jsonbset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * jsonbset_start_value_w(const Set * s) {
  return jsonbset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int jsonbset_value_n_w(const Set * s, int n, Jsonb * *_out) {
  Jsonb * r;
  if (!jsonbset_value_n(s, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Jsonb ** jsonbset_values_w(const Set * s, int * count) {
  return jsonbset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
Set * concat_jsonb_jsonbset_w(const Jsonb * jb, const Set * s) {
  return concat_jsonb_jsonbset(jb, s);
}

EMSCRIPTEN_KEEPALIVE
Set * concat_jsonbset_jsonb_w(const Set * s, const Jsonb * jb) {
  return concat_jsonbset_jsonb(s, jb);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_array_length_w(const Set * set) {
  return jsonbset_array_length(set);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_object_field_w(const Set * set, const char * key, nullHandleType null_handle) {
  text *_txt_key = cstring_to_text(key);
  Set * _r = jsonbset_object_field(set, _txt_key, null_handle);
  free(_txt_key);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_object_field_text_w(const Set * set, const char * key, nullHandleType null_handle) {
  text *_txt_key = cstring_to_text(key);
  Set * _r = jsonbset_object_field_text(set, _txt_key, null_handle);
  free(_txt_key);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_array_element_w(const Set * set, int idx, nullHandleType null_handle) {
  return jsonbset_array_element(set, idx, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_array_element_text_w(const Set * set, int idx, nullHandleType null_handle) {
  return jsonbset_array_element_text(set, idx, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_delete_index_w(const Set * set, int idx) {
  return jsonbset_delete_index(set, idx);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_delete_w(const Set * set, const char * key) {
  text *_txt_key = cstring_to_text(key);
  Set * _r = jsonbset_delete(set, _txt_key);
  free(_txt_key);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_delete_array_w(const Set * set, text ** keys, int count) {
  return jsonbset_delete_array(set, keys, count);
}

EMSCRIPTEN_KEEPALIVE
bool * jsonbset_exists_w(const Set * set, const char * key, int * count) {
  text *_txt_key = cstring_to_text(key);
  bool * _r = jsonbset_exists(set, _txt_key, count);
  free(_txt_key);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
bool * jsonbset_exists_array_w(const Set * set, text ** keys, int count, int any, int * rescount) {
  return jsonbset_exists_array(set, keys, count, (bool) any, rescount);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_set_w(const Set * set, text ** keys, int count, const Jsonb * newjb, int create) {
  return jsonbset_set(set, keys, count, newjb, (bool) create);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_set_lax_w(const Set * set, text ** keys, int count, const Jsonb * newjb, int create, const char * null_handle) {
  text *_txt_null_handle = cstring_to_text(null_handle);
  Set * _r = jsonbset_set_lax(set, keys, count, newjb, (bool) create, _txt_null_handle);
  free(_txt_null_handle);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_to_alphanumset_w(const Set * set, const char * key, MeosType settype, nullHandleType null_handle) {
  return jsonbset_to_alphanumset(set, key, settype, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_to_intset_w(const Set * set, const char * key, nullHandleType null_handle) {
  return jsonbset_to_intset(set, key, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_to_bigintset_w(const Set * set, const char * key, nullHandleType null_handle) {
  return jsonbset_to_bigintset(set, key, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_to_floatset_w(const Set * set, const char * key, nullHandleType null_handle) {
  return jsonbset_to_floatset(set, key, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_to_textset_key_w(const Set * set, const char * key, nullHandleType null_handle) {
  return jsonbset_to_textset_key(set, key, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_strip_nulls_w(const Set * set, int strip_in_arrays) {
  return jsonbset_strip_nulls(set, (bool) strip_in_arrays);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_pretty_w(const Set * set) {
  return jsonbset_pretty(set);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_delete_path_w(const Set * set, text ** path_elems, int path_len) {
  return jsonbset_delete_path(set, path_elems, path_len);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_extract_path_w(const Set * set, text ** path_elems, int path_len, nullHandleType null_handle) {
  return jsonbset_extract_path(set, path_elems, path_len, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_extract_path_text_w(const Set * set, text ** path_elems, int path_len, nullHandleType null_handle) {
  return jsonbset_extract_path_text(set, path_elems, path_len, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_insert_w(const Set * set, text ** path_elems, int path_len, const Jsonb * newjb, int after) {
  return jsonbset_insert(set, path_elems, path_len, newjb, (bool) after);
}

EMSCRIPTEN_KEEPALIVE
bool * jsonbset_path_exists_w(const Set * set, const JsonPath * jp, const Jsonb * vars, int silent, int tz, int * count) {
  return jsonbset_path_exists(set, jp, vars, (bool) silent, (bool) tz, count);
}

EMSCRIPTEN_KEEPALIVE
bool * jsonbset_path_match_w(const Set * set, const JsonPath * jp, const Jsonb * vars, int silent, int tz, int * count) {
  return jsonbset_path_match(set, jp, vars, (bool) silent, (bool) tz, count);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_path_query_array_w(const Set * set, const JsonPath * jp, const Jsonb * vars, int silent, int tz) {
  return jsonbset_path_query_array(set, jp, vars, (bool) silent, (bool) tz);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonbset_path_query_first_w(const Set * set, const JsonPath * jp, const Jsonb * vars, int silent, int tz) {
  return jsonbset_path_query_first(set, jp, vars, (bool) silent, (bool) tz);
}

EMSCRIPTEN_KEEPALIVE
int contained_jsonb_set_w(const Jsonb * jb, const Set * s) {
  return (int) contained_jsonb_set(jb, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_jsonb_w(const Set * s, Jsonb * jb) {
  return (int) contains_set_jsonb(s, jb);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_jsonb_set_w(const Jsonb * jb, const Set * s) {
  return intersection_jsonb_set(jb, s);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_jsonb_w(const Set * s, const Jsonb * jb) {
  return intersection_set_jsonb(s, jb);
}

EMSCRIPTEN_KEEPALIVE
Set * jsonb_union_transfn_w(Set * state, const Jsonb * jb) {
  return jsonb_union_transfn(state, jb);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_jsonb_set_w(const Jsonb * jb, const Set * s) {
  return minus_jsonb_set(jb, s);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_jsonb_w(const Set * s, const Jsonb * jb) {
  return minus_set_jsonb(s, jb);
}

EMSCRIPTEN_KEEPALIVE
Set * union_jsonb_set_w(const Jsonb * jb, const Set * s) {
  return union_jsonb_set(jb, s);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_jsonb_w(const Set * s, const Jsonb * jb) {
  return union_set_jsonb(s, jb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_from_mfjson_w(const char * str) {
  return tjsonb_from_mfjson(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_in_w(const char * str) {
  return tjsonb_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_from_base_temp_w(const Jsonb * jsonb, const Temporal * temp) {
  return tjsonb_from_base_temp(jsonb, temp);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tjsonbinst_make_w(const Jsonb * jsonb, long long t) {
  return tjsonbinst_make(jsonb, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tjsonbseq_from_base_tstzset_w(const Jsonb * jsonb, const Set * s) {
  return tjsonbseq_from_base_tstzset(jsonb, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tjsonbseq_from_base_tstzspan_w(const Jsonb * jsonb, const Span * sp) {
  return tjsonbseq_from_base_tstzspan(jsonb, sp);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tjsonbseqset_from_base_tstzspanset_w(const Jsonb * jsonb, const SpanSet * ss) {
  return tjsonbseqset_from_base_tstzspanset(jsonb, ss);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_to_ttext_w(const Temporal * temp) {
  return tjsonb_to_ttext(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttext_to_tjsonb_w(const Temporal * temp) {
  return ttext_to_tjsonb(temp);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * tjsonb_end_value_w(const Temporal * temp) {
  return tjsonb_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * tjsonb_start_value_w(const Temporal * temp) {
  return tjsonb_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
Jsonb * tjsonb_value_w(const Temporal * temp) {
  return tjsonb_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tjsonb_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, Jsonb * *_out) {
  Jsonb * r;
  if (!tjsonb_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tjsonb_value_n_w(const Temporal * temp, int n, Jsonb * *_out) {
  Jsonb * r;
  if (!tjsonb_value_n(temp, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Jsonb ** tjsonb_values_w(const Temporal * temp, int * count) {
  return tjsonb_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** tjsonb_unnest_w(const Temporal * temp, Jsonb *** values, int * count) {
  return tjsonb_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * concat_jsonb_tjsonb_w(const Jsonb * jb, const Temporal * temp) {
  return concat_jsonb_tjsonb(jb, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * concat_tjsonb_jsonb_w(const Temporal * temp, const Jsonb * jb) {
  return concat_tjsonb_jsonb(temp, jb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * concat_tjsonb_tjsonb_w(const Temporal * temp1, const Temporal * temp2) {
  return concat_tjsonb_tjsonb(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * contained_jsonb_tjsonb_w(const Jsonb * jb, const Temporal * temp) {
  return contained_jsonb_tjsonb(jb, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * contained_tjsonb_jsonb_w(const Temporal * temp, const Jsonb * jb) {
  return contained_tjsonb_jsonb(temp, jb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * contained_tjsonb_tjsonb_w(const Temporal * temp1, const Temporal * temp2) {
  return contained_tjsonb_tjsonb(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * contains_jsonb_tjsonb_w(const Jsonb * jb, const Temporal * temp) {
  return contains_jsonb_tjsonb(jb, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * contains_tjsonb_jsonb_w(const Temporal * temp, const Jsonb * jb) {
  return contains_tjsonb_jsonb(temp, jb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * contains_tjsonb_tjsonb_w(const Temporal * temp1, const Temporal * temp2) {
  return contains_tjsonb_tjsonb(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
const char * nullhandletype_name_w(nullHandleType handletype) {
  return nullhandletype_name(handletype);
}

EMSCRIPTEN_KEEPALIVE
nullHandleType nullhandletype_from_string_w(const char * str) {
  return nullhandletype_from_string(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjson_array_element_w(const Temporal * temp, int idx, nullHandleType null_handle) {
  return tjson_array_element(temp, idx, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjson_array_length_w(const Temporal * temp) {
  return tjson_array_length(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjson_extract_path_w(const Temporal * temp, text ** path_elems, int path_len, nullHandleType null_handle) {
  return tjson_extract_path(temp, path_elems, path_len, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjson_object_field_w(const Temporal * temp, const char * key, nullHandleType null_handle) {
  text *_txt_key = cstring_to_text(key);
  Temporal * _r = tjson_object_field(temp, _txt_key, null_handle);
  free(_txt_key);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjson_strip_nulls_w(const Temporal * temp, int strip_in_arrays) {
  return tjson_strip_nulls(temp, (bool) strip_in_arrays);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_array_element_w(const Temporal * temp, int idx, nullHandleType null_handle) {
  return tjsonb_array_element(temp, idx, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_array_element_text_w(const Temporal * temp, int idx, nullHandleType null_handle) {
  return tjsonb_array_element_text(temp, idx, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_array_length_w(const Temporal * temp) {
  return tjsonb_array_length(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_delete_w(const Temporal * temp, const char * key) {
  text *_txt_key = cstring_to_text(key);
  Temporal * _r = tjsonb_delete(temp, _txt_key);
  free(_txt_key);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_delete_array_w(const Temporal * temp, text ** keys, int count) {
  return tjsonb_delete_array(temp, keys, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_delete_index_w(const Temporal * temp, int idx) {
  return tjsonb_delete_index(temp, idx);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_delete_path_w(const Temporal * temp, text ** path_elems, int path_len) {
  return tjsonb_delete_path(temp, path_elems, path_len);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_exists_w(const Temporal * temp, const char * key) {
  text *_txt_key = cstring_to_text(key);
  Temporal * _r = tjsonb_exists(temp, _txt_key);
  free(_txt_key);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_exists_all_w(const Temporal * temp, text ** keys, int count) {
  return tjsonb_exists_all(temp, keys, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_exists_any_w(const Temporal * temp, text ** keys, int count) {
  return tjsonb_exists_any(temp, keys, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_exists_array_w(const Temporal * temp, text ** keys, int count, int any) {
  return tjsonb_exists_array(temp, keys, count, (bool) any);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_extract_path_w(const Temporal * temp, text ** path_elems, int path_len, nullHandleType null_handle) {
  return tjsonb_extract_path(temp, path_elems, path_len, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_extract_path_text_w(const Temporal * temp, text ** path_elems, int path_len, nullHandleType null_handle) {
  return tjsonb_extract_path_text(temp, path_elems, path_len, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_insert_w(const Temporal * temp, text ** keys, int count, const Jsonb * newjb, int after) {
  return tjsonb_insert(temp, keys, count, newjb, (bool) after);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_object_field_w(const Temporal * temp, const char * key, nullHandleType null_handle) {
  text *_txt_key = cstring_to_text(key);
  Temporal * _r = tjsonb_object_field(temp, _txt_key, null_handle);
  free(_txt_key);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_object_field_text_w(const Temporal * temp, const char * key, nullHandleType null_handle) {
  text *_txt_key = cstring_to_text(key);
  Temporal * _r = tjsonb_object_field_text(temp, _txt_key, null_handle);
  free(_txt_key);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_path_exists_w(const Temporal * temp, const JsonPath * jp, const Jsonb * vars, int silent, int tz) {
  return tjsonb_path_exists(temp, jp, vars, (bool) silent, (bool) tz);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_path_match_w(const Temporal * temp, const JsonPath * jp, const Jsonb * vars, int silent, int tz) {
  return tjsonb_path_match(temp, jp, vars, (bool) silent, (bool) tz);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_path_query_array_w(const Temporal * temp, const JsonPath * jp, const Jsonb * vars, int silent, int tz) {
  return tjsonb_path_query_array(temp, jp, vars, (bool) silent, (bool) tz);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_path_query_first_w(const Temporal * temp, const JsonPath * jp, const Jsonb * vars, int silent, int tz) {
  return tjsonb_path_query_first(temp, jp, vars, (bool) silent, (bool) tz);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_pretty_w(const Temporal * temp) {
  return tjsonb_pretty(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_set_w(const Temporal * temp, text ** keys, int count, const Jsonb * newjb, int create) {
  return tjsonb_set(temp, keys, count, newjb, (bool) create);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_set_lax_w(const Temporal * temp, text ** keys, int count, const Jsonb * newjb, int create, const char * null_handle) {
  text *_txt_null_handle = cstring_to_text(null_handle);
  Temporal * _r = tjsonb_set_lax(temp, keys, count, newjb, (bool) create, _txt_null_handle);
  free(_txt_null_handle);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_strip_nulls_w(const Temporal * temp, int strip_in_arrays) {
  return tjsonb_strip_nulls(temp, (bool) strip_in_arrays);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_to_tbigint_w(const Temporal * temp, const char * key, nullHandleType null_handle) {
  return tjsonb_to_tbigint(temp, key, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_to_tbool_w(const Temporal * temp, const char * key, nullHandleType null_handle) {
  return tjsonb_to_tbool(temp, key, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_to_tfloat_w(const Temporal * temp, const char * key, interpType interp, nullHandleType null_handle) {
  return tjsonb_to_tfloat(temp, key, interp, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_to_tgeogpoint_w(const Temporal * temp, const char * key, interpType interp, nullHandleType null_handle) {
  return tjsonb_to_tgeogpoint(temp, key, interp, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_to_tgeography_w(const Temporal * temp, const char * key, nullHandleType null_handle) {
  return tjsonb_to_tgeography(temp, key, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_to_tgeometry_w(const Temporal * temp, const char * key, nullHandleType null_handle) {
  return tjsonb_to_tgeometry(temp, key, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_to_tgeompoint_w(const Temporal * temp, const char * key, interpType interp, nullHandleType null_handle) {
  return tjsonb_to_tgeompoint(temp, key, interp, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_to_tint_w(const Temporal * temp, const char * key, nullHandleType null_handle) {
  return tjsonb_to_tint(temp, key, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_to_ttext_key_w(const Temporal * temp, const char * key, nullHandleType null_handle) {
  return tjsonb_to_ttext_key(temp, key, null_handle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_at_value_w(const Temporal * temp, const Jsonb * jsb) {
  return tjsonb_at_value(temp, jsb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tjsonb_minus_value_w(const Temporal * temp, const Jsonb * jsb) {
  return tjsonb_minus_value(temp, jsb);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_jsonb_tjsonb_w(const Jsonb * jb, const Temporal * temp) {
  return always_eq_jsonb_tjsonb(jb, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tjsonb_jsonb_w(const Temporal * temp, const Jsonb * jb) {
  return always_eq_tjsonb_jsonb(temp, jb);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tjsonb_tjsonb_w(const Temporal * temp1, const Temporal * temp2) {
  return always_eq_tjsonb_tjsonb(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_jsonb_tjsonb_w(const Jsonb * jb, const Temporal * temp) {
  return always_ne_jsonb_tjsonb(jb, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tjsonb_jsonb_w(const Temporal * temp, const Jsonb * jb) {
  return always_ne_tjsonb_jsonb(temp, jb);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tjsonb_tjsonb_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ne_tjsonb_tjsonb(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_jsonb_tjsonb_w(const Jsonb * jb, const Temporal * temp) {
  return ever_eq_jsonb_tjsonb(jb, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tjsonb_jsonb_w(const Temporal * temp, const Jsonb * jb) {
  return ever_eq_tjsonb_jsonb(temp, jb);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tjsonb_tjsonb_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_eq_tjsonb_tjsonb(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_jsonb_tjsonb_w(const Jsonb * jb, const Temporal * temp) {
  return ever_ne_jsonb_tjsonb(jb, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tjsonb_jsonb_w(const Temporal * temp, const Jsonb * jb) {
  return ever_ne_tjsonb_jsonb(temp, jb);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tjsonb_tjsonb_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ne_tjsonb_tjsonb(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_jsonb_tjsonb_w(const Jsonb * jb, const Temporal * temp) {
  return teq_jsonb_tjsonb(jb, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_tjsonb_jsonb_w(const Temporal * temp, const Jsonb * jb) {
  return teq_tjsonb_jsonb(temp, jb);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_jsonb_tjsonb_w(const Jsonb * jb, const Temporal * temp) {
  return tne_jsonb_tjsonb(jb, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_tjsonb_jsonb_w(const Temporal * temp, const Jsonb * jb) {
  return tne_tjsonb_jsonb(temp, jb);
}


/* === meos_npoint.h === */

EMSCRIPTEN_KEEPALIVE
uint8 * npoint_as_ewkb_w(const Npoint * np, uint8 variant, size_t * size_out) {
  return npoint_as_ewkb(np, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * npoint_as_ewkt_w(const Npoint * np, int maxdd, size_t * size_out) {
  return npoint_as_ewkt(np, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * npoint_as_hexewkb_w(const Npoint * np, uint8 variant, size_t * size_out) {
  return npoint_as_hexewkb(np, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * npoint_as_hexwkb_w(const Npoint * np, uint8 variant, size_t * size_out) {
  return npoint_as_hexwkb(np, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * npoint_as_text_w(const Npoint * np, int maxdd, size_t * size_out) {
  return npoint_as_text(np, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char ** npointarr_as_ewkt_w(const Npoint ** nparr, int count, int maxdd) {
  return npointarr_as_ewkt(nparr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
char ** npointarr_as_text_w(const Npoint ** nparr, int count, int maxdd) {
  return npointarr_as_text(nparr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
uint8 * npoint_as_wkb_w(const Npoint * np, uint8 variant, size_t * size_out) {
  return npoint_as_wkb(np, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
Npoint * npoint_from_hexwkb_w(const char * hexwkb) {
  return npoint_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
Npoint * npoint_from_wkb_w(const uint8 * wkb, size_t size) {
  return npoint_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
Npoint * npoint_in_w(const char * str) {
  return npoint_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * npoint_out_w(const Npoint * np, int maxdd, size_t * size_out) {
  return npoint_out(np, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * nsegment_as_hexewkb_w(const Nsegment * ns, uint8 variant, size_t * size_out) {
  return nsegment_as_hexewkb(ns, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * nsegment_as_hexwkb_w(const Nsegment * ns, uint8 variant, size_t * size_out) {
  return nsegment_as_hexwkb(ns, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * nsegment_as_wkb_w(const Nsegment * ns, uint8 variant, size_t * size_out) {
  return nsegment_as_wkb(ns, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
Nsegment * nsegment_from_hexwkb_w(const char * hexwkb) {
  return nsegment_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
Nsegment * nsegment_from_wkb_w(const uint8 * wkb, size_t size) {
  return nsegment_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
Nsegment * nsegment_in_w(const char * str) {
  return nsegment_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * nsegment_out_w(const Nsegment * ns, int maxdd, size_t * size_out) {
  return nsegment_out(ns, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * nsegment_as_ewkb_w(const Nsegment * ns, uint8 variant, size_t * size_out) {
  return nsegment_as_ewkb(ns, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * nsegment_as_ewkt_w(const Nsegment * ns, int maxdd, size_t * size_out) {
  return nsegment_as_ewkt(ns, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * nsegment_as_text_w(const Nsegment * ns, int maxdd, size_t * size_out) {
  return nsegment_as_text(ns, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
Npoint * npoint_copy_w(const Npoint * np) {
  return npoint_copy(np);
}

EMSCRIPTEN_KEEPALIVE
Npoint * npoint_make_w(int64 rid, double pos) {
  return npoint_make(rid, pos);
}

EMSCRIPTEN_KEEPALIVE
Nsegment * nsegment_copy_w(const Nsegment * ns) {
  return nsegment_copy(ns);
}

EMSCRIPTEN_KEEPALIVE
Nsegment * nsegment_make_w(int64 rid, double pos1, double pos2) {
  return nsegment_make(rid, pos1, pos2);
}

EMSCRIPTEN_KEEPALIVE
Npoint * geompoint_to_npoint_w(const GSERIALIZED * gs) {
  return geompoint_to_npoint(gs);
}

EMSCRIPTEN_KEEPALIVE
Npoint * geompoint_to_npoint_tolerance_w(const GSERIALIZED * gs, double tolerance) {
  return geompoint_to_npoint_tolerance(gs, tolerance);
}

EMSCRIPTEN_KEEPALIVE
Nsegment * geom_to_nsegment_w(const GSERIALIZED * gs) {
  return geom_to_nsegment(gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * npoint_to_geompoint_w(const Npoint * np) {
  return npoint_to_geompoint(np);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * npoint_to_geog_w(const Npoint * np) {
  return npoint_to_geog(np);
}

EMSCRIPTEN_KEEPALIVE
Nsegment * npoint_to_nsegment_w(const Npoint * np) {
  return npoint_to_nsegment(np);
}

EMSCRIPTEN_KEEPALIVE
STBox * npoint_to_stbox_w(const Npoint * np) {
  return npoint_to_stbox(np);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * nsegment_to_geom_w(const Nsegment * ns) {
  return nsegment_to_geom(ns);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * nsegment_to_geog_w(const Nsegment * ns) {
  return nsegment_to_geog(ns);
}

EMSCRIPTEN_KEEPALIVE
STBox * nsegment_to_stbox_w(const Nsegment * ns) {
  return nsegment_to_stbox(ns);
}

EMSCRIPTEN_KEEPALIVE
uint32 npoint_hash_w(const Npoint * np) {
  return npoint_hash(np);
}

EMSCRIPTEN_KEEPALIVE
uint64 npoint_hash_extended_w(const Npoint * np, uint64 seed) {
  return npoint_hash_extended(np, seed);
}

EMSCRIPTEN_KEEPALIVE
double npoint_position_w(const Npoint * np) {
  return npoint_position(np);
}

EMSCRIPTEN_KEEPALIVE
int64 npoint_route_w(const Npoint * np) {
  return npoint_route(np);
}

EMSCRIPTEN_KEEPALIVE
double nsegment_end_position_w(const Nsegment * ns) {
  return nsegment_end_position(ns);
}

EMSCRIPTEN_KEEPALIVE
int64 nsegment_route_w(const Nsegment * ns) {
  return nsegment_route(ns);
}

EMSCRIPTEN_KEEPALIVE
double nsegment_start_position_w(const Nsegment * ns) {
  return nsegment_start_position(ns);
}

EMSCRIPTEN_KEEPALIVE
int route_exists_w(int64 rid) {
  return (int) route_exists(rid);
}

EMSCRIPTEN_KEEPALIVE
const GSERIALIZED * route_geom_w(int64 rid) {
  return route_geom(rid);
}

EMSCRIPTEN_KEEPALIVE
double route_length_w(int64 rid) {
  return route_length(rid);
}

EMSCRIPTEN_KEEPALIVE
Npoint * npoint_round_w(const Npoint * np, int maxdd) {
  return npoint_round(np, maxdd);
}

EMSCRIPTEN_KEEPALIVE
Nsegment * nsegment_round_w(const Nsegment * ns, int maxdd) {
  return nsegment_round(ns, maxdd);
}

EMSCRIPTEN_KEEPALIVE
int32 get_srid_ways_w() {
  return get_srid_ways();
}

EMSCRIPTEN_KEEPALIVE
int32 npoint_srid_w(const Npoint * np) {
  return npoint_srid(np);
}

EMSCRIPTEN_KEEPALIVE
int32 nsegment_srid_w(const Nsegment * ns) {
  return nsegment_srid(ns);
}

EMSCRIPTEN_KEEPALIVE
STBox * npoint_timestamptz_to_stbox_w(const Npoint * np, long long t) {
  return npoint_timestamptz_to_stbox(np, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
STBox * npoint_tstzspan_to_stbox_w(const Npoint * np, const Span * s) {
  return npoint_tstzspan_to_stbox(np, s);
}

EMSCRIPTEN_KEEPALIVE
int npoint_cmp_w(const Npoint * np1, const Npoint * np2) {
  return npoint_cmp(np1, np2);
}

EMSCRIPTEN_KEEPALIVE
int npoint_eq_w(const Npoint * np1, const Npoint * np2) {
  return (int) npoint_eq(np1, np2);
}

EMSCRIPTEN_KEEPALIVE
int npoint_ge_w(const Npoint * np1, const Npoint * np2) {
  return (int) npoint_ge(np1, np2);
}

EMSCRIPTEN_KEEPALIVE
int npoint_gt_w(const Npoint * np1, const Npoint * np2) {
  return (int) npoint_gt(np1, np2);
}

EMSCRIPTEN_KEEPALIVE
int npoint_le_w(const Npoint * np1, const Npoint * np2) {
  return (int) npoint_le(np1, np2);
}

EMSCRIPTEN_KEEPALIVE
int npoint_lt_w(const Npoint * np1, const Npoint * np2) {
  return (int) npoint_lt(np1, np2);
}

EMSCRIPTEN_KEEPALIVE
int npoint_ne_w(const Npoint * np1, const Npoint * np2) {
  return (int) npoint_ne(np1, np2);
}

EMSCRIPTEN_KEEPALIVE
int nsegment_cmp_w(const Nsegment * ns1, const Nsegment * ns2) {
  return nsegment_cmp(ns1, ns2);
}

EMSCRIPTEN_KEEPALIVE
int nsegment_eq_w(const Nsegment * ns1, const Nsegment * ns2) {
  return (int) nsegment_eq(ns1, ns2);
}

EMSCRIPTEN_KEEPALIVE
int nsegment_ge_w(const Nsegment * ns1, const Nsegment * ns2) {
  return (int) nsegment_ge(ns1, ns2);
}

EMSCRIPTEN_KEEPALIVE
int nsegment_gt_w(const Nsegment * ns1, const Nsegment * ns2) {
  return (int) nsegment_gt(ns1, ns2);
}

EMSCRIPTEN_KEEPALIVE
uint32 nsegment_hash_w(const Nsegment * ns) {
  return nsegment_hash(ns);
}

EMSCRIPTEN_KEEPALIVE
uint64 nsegment_hash_extended_w(const Nsegment * ns, uint64 seed) {
  return nsegment_hash_extended(ns, seed);
}

EMSCRIPTEN_KEEPALIVE
int nsegment_le_w(const Nsegment * ns1, const Nsegment * ns2) {
  return (int) nsegment_le(ns1, ns2);
}

EMSCRIPTEN_KEEPALIVE
int nsegment_lt_w(const Nsegment * ns1, const Nsegment * ns2) {
  return (int) nsegment_lt(ns1, ns2);
}

EMSCRIPTEN_KEEPALIVE
int nsegment_ne_w(const Nsegment * ns1, const Nsegment * ns2) {
  return (int) nsegment_ne(ns1, ns2);
}

EMSCRIPTEN_KEEPALIVE
uint8 * nsegment_sortkey_w(const Nsegment * ns, size_t * size) {
  return nsegment_sortkey(ns, size);
}

EMSCRIPTEN_KEEPALIVE
Set * npointset_in_w(const char * str) {
  return npointset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * npointset_make_w(const Npoint * values, int count) {
  return npointset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Set * npoint_to_set_w(const Npoint * np) {
  return npoint_to_set(np);
}

EMSCRIPTEN_KEEPALIVE
Npoint * npointset_end_value_w(const Set * s) {
  return npointset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
Set * npointset_routes_w(const Set * s) {
  return npointset_routes(s);
}

EMSCRIPTEN_KEEPALIVE
Npoint * npointset_start_value_w(const Set * s) {
  return npointset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int npointset_value_n_w(const Set * s, int n, Npoint * *_out) {
  Npoint * r;
  if (!npointset_value_n(s, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Npoint ** npointset_values_w(const Set * s, int * count) {
  return npointset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
int contained_npoint_set_w(const Npoint * np, const Set * s) {
  return (int) contained_npoint_set(np, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_npoint_w(const Set * s, const Npoint * np) {
  return (int) contains_set_npoint(s, np);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_npoint_set_w(const Npoint * np, const Set * s) {
  return intersection_npoint_set(np, s);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_npoint_w(const Set * s, const Npoint * np) {
  return intersection_set_npoint(s, np);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_npoint_set_w(const Npoint * np, const Set * s) {
  return minus_npoint_set(np, s);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_npoint_w(const Set * s, const Npoint * np) {
  return minus_set_npoint(s, np);
}

EMSCRIPTEN_KEEPALIVE
Set * npoint_union_transfn_w(Set * state, const Npoint * np) {
  return npoint_union_transfn(state, np);
}

EMSCRIPTEN_KEEPALIVE
Set * union_npoint_set_w(const Npoint * np, const Set * s) {
  return union_npoint_set(np, s);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_npoint_w(const Set * s, const Npoint * np) {
  return union_set_npoint(s, np);
}

EMSCRIPTEN_KEEPALIVE
double distance_set_npoint_w(const Set * s, const Npoint * np) {
  return distance_set_npoint(s, np);
}

EMSCRIPTEN_KEEPALIVE
double distance_npointset_npointset_w(const Set * s1, const Set * s2) {
  return distance_npointset_npointset(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_in_w(const char * str) {
  return tnpoint_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_from_mfjson_w(const char * mfjson) {
  return tnpoint_from_mfjson(mfjson);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tnpointinst_make_w(const Npoint * np, long long t) {
  return tnpointinst_make(np, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_from_base_temp_w(const Npoint * np, const Temporal * temp) {
  return tnpoint_from_base_temp(np, temp);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tnpointseq_from_base_tstzset_w(const Npoint * np, const Set * s) {
  return tnpointseq_from_base_tstzset(np, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tnpointseq_from_base_tstzspan_w(const Npoint * np, const Span * s, interpType interp) {
  return tnpointseq_from_base_tstzspan(np, s, interp);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tnpointseqset_from_base_tstzspanset_w(const Npoint * np, const SpanSet * ss, interpType interp) {
  return tnpointseqset_from_base_tstzspanset(np, ss, interp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeompoint_to_tnpoint_w(const Temporal * temp) {
  return tgeompoint_to_tnpoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_to_tgeompoint_w(const Temporal * temp) {
  return tnpoint_to_tgeompoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_to_tgeogpoint_w(const Temporal * temp) {
  return tnpoint_to_tgeogpoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_cumulative_length_w(const Temporal * temp) {
  return tnpoint_cumulative_length(temp);
}

EMSCRIPTEN_KEEPALIVE
Npoint * tnpoint_end_value_w(const Temporal * temp) {
  return tnpoint_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
double tnpoint_length_w(const Temporal * temp) {
  return tnpoint_length(temp);
}

EMSCRIPTEN_KEEPALIVE
Nsegment ** tnpoint_positions_w(const Temporal * temp, int * count) {
  return tnpoint_positions(temp, count);
}

EMSCRIPTEN_KEEPALIVE
int64 tnpoint_route_w(const Temporal * temp) {
  return tnpoint_route(temp);
}

EMSCRIPTEN_KEEPALIVE
Set * tnpoint_routes_w(const Temporal * temp) {
  return tnpoint_routes(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_speed_w(const Temporal * temp) {
  return tnpoint_speed(temp);
}

EMSCRIPTEN_KEEPALIVE
Npoint * tnpoint_start_value_w(const Temporal * temp) {
  return tnpoint_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tnpoint_trajectory_w(const Temporal * temp) {
  return tnpoint_trajectory(temp);
}

EMSCRIPTEN_KEEPALIVE
Npoint * tnpoint_value_w(const Temporal * temp) {
  return tnpoint_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tnpoint_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, Npoint * *_out) {
  Npoint * r;
  if (!tnpoint_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tnpoint_value_n_w(const Temporal * temp, int n, Npoint * *_out) {
  Npoint * r;
  if (!tnpoint_value_n(temp, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Npoint ** tnpoint_values_w(const Temporal * temp, int * count) {
  return tnpoint_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** tnpoint_unnest_w(const Temporal * temp, Npoint *** values, int * count) {
  return tnpoint_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tnpoint_twcentroid_w(const Temporal * temp) {
  return tnpoint_twcentroid(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_at_geom_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tnpoint_at_geom(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_at_npoint_w(const Temporal * temp, const Npoint * np) {
  return tnpoint_at_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_at_npointset_w(const Temporal * temp, const Set * s) {
  return tnpoint_at_npointset(temp, s);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_at_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return tnpoint_at_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_minus_geom_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tnpoint_minus_geom(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_minus_npoint_w(const Temporal * temp, const Npoint * np) {
  return tnpoint_minus_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_minus_npointset_w(const Temporal * temp, const Set * s) {
  return tnpoint_minus_npointset(temp, s);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tnpoint_minus_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return tnpoint_minus_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tnpoint_npoint_w(const Temporal * temp, const Npoint * np) {
  return tdistance_tnpoint_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tnpoint_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tdistance_tnpoint_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return tdistance_tnpoint_tnpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
double nad_tnpoint_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return nad_tnpoint_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
double nad_tnpoint_npoint_w(const Temporal * temp, const Npoint * np) {
  return nad_tnpoint_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
double nad_tnpoint_stbox_w(const Temporal * temp, const STBox * bbox) {
  return nad_tnpoint_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
double nad_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return nad_tnpoint_tnpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tnpoint_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return nai_tnpoint_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tnpoint_npoint_w(const Temporal * temp, const Npoint * np) {
  return nai_tnpoint_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return nai_tnpoint_tnpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tnpoint_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return shortestline_tnpoint_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tnpoint_npoint_w(const Temporal * temp, const Npoint * np) {
  return shortestline_tnpoint_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return shortestline_tnpoint_tnpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tnpoint_tcentroid_transfn_w(SkipList * state, const Temporal * temp) {
  return tnpoint_tcentroid_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_npoint_tnpoint_w(const Npoint * np, const Temporal * temp) {
  return always_eq_npoint_tnpoint(np, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tnpoint_npoint_w(const Temporal * temp, const Npoint * np) {
  return always_eq_tnpoint_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return always_eq_tnpoint_tnpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_npoint_tnpoint_w(const Npoint * np, const Temporal * temp) {
  return always_ne_npoint_tnpoint(np, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tnpoint_npoint_w(const Temporal * temp, const Npoint * np) {
  return always_ne_tnpoint_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ne_tnpoint_tnpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_stbox_tnpoint_w(const STBox * bbox, const Temporal * temp) {
  return always_overlaps_stbox_tnpoint(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tnpoint_stbox_w(const Temporal * temp, const STBox * bbox) {
  return always_overlaps_tnpoint_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return always_overlaps_tnpoint_tnpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_npoint_tnpoint_w(const Npoint * np, const Temporal * temp) {
  return ever_eq_npoint_tnpoint(np, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tnpoint_npoint_w(const Temporal * temp, const Npoint * np) {
  return ever_eq_tnpoint_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_eq_tnpoint_tnpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_npoint_tnpoint_w(const Npoint * np, const Temporal * temp) {
  return ever_ne_npoint_tnpoint(np, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tnpoint_npoint_w(const Temporal * temp, const Npoint * np) {
  return ever_ne_tnpoint_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ne_tnpoint_tnpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_stbox_tnpoint_w(const STBox * bbox, const Temporal * temp) {
  return ever_overlaps_stbox_tnpoint(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tnpoint_stbox_w(const Temporal * temp, const STBox * bbox) {
  return ever_overlaps_tnpoint_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_overlaps_tnpoint_tnpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_tnpoint_npoint_w(const Temporal * temp, const Npoint * np) {
  return teq_tnpoint_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_tnpoint_npoint_w(const Temporal * temp, const Npoint * np) {
  return tne_tnpoint_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
int contained_rid_bigint_tnpoint_w(int64 rid, const Temporal * temp) {
  return (int) contained_rid_bigint_tnpoint(rid, temp);
}

EMSCRIPTEN_KEEPALIVE
int contained_rid_bigintset_tnpoint_w(const Set * s, const Temporal * temp) {
  return (int) contained_rid_bigintset_tnpoint(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int contained_rid_npoint_tnpoint_w(const Npoint * np, const Temporal * temp) {
  return (int) contained_rid_npoint_tnpoint(np, temp);
}

EMSCRIPTEN_KEEPALIVE
int contained_rid_tnpoint_bigintset_w(const Temporal * temp, const Set * s) {
  return (int) contained_rid_tnpoint_bigintset(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int contained_rid_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) contained_rid_tnpoint_tnpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int contains_rid_bigintset_tnpoint_w(const Set * s, const Temporal * temp) {
  return (int) contains_rid_bigintset_tnpoint(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int contains_rid_tnpoint_bigint_w(const Temporal * temp, int64 rid) {
  return (int) contains_rid_tnpoint_bigint(temp, rid);
}

EMSCRIPTEN_KEEPALIVE
int contains_rid_tnpoint_bigintset_w(const Temporal * temp, const Set * s) {
  return (int) contains_rid_tnpoint_bigintset(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_rid_tnpoint_npoint_w(const Temporal * temp, const Npoint * np) {
  return (int) contains_rid_tnpoint_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
int contains_rid_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) contains_rid_tnpoint_tnpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_rid_bigintset_tnpoint_w(const Set * s, const Temporal * temp) {
  return (int) overlaps_rid_bigintset_tnpoint(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_rid_tnpoint_bigintset_w(const Temporal * temp, const Set * s) {
  return (int) overlaps_rid_tnpoint_bigintset(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_rid_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overlaps_rid_tnpoint_tnpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int same_rid_bigint_tnpoint_w(int64 rid, const Temporal * temp) {
  return (int) same_rid_bigint_tnpoint(rid, temp);
}

EMSCRIPTEN_KEEPALIVE
int same_rid_bigintset_tnpoint_w(const Set * s, const Temporal * temp) {
  return (int) same_rid_bigintset_tnpoint(s, temp);
}

EMSCRIPTEN_KEEPALIVE
int same_rid_npoint_tnpoint_w(const Npoint * np, const Temporal * temp) {
  return (int) same_rid_npoint_tnpoint(np, temp);
}

EMSCRIPTEN_KEEPALIVE
int same_rid_tnpoint_bigint_w(const Temporal * temp, int64 rid) {
  return (int) same_rid_tnpoint_bigint(temp, rid);
}

EMSCRIPTEN_KEEPALIVE
int same_rid_tnpoint_bigintset_w(const Temporal * temp, const Set * s) {
  return (int) same_rid_tnpoint_bigintset(temp, s);
}

EMSCRIPTEN_KEEPALIVE
int same_rid_tnpoint_npoint_w(const Temporal * temp, const Npoint * np) {
  return (int) same_rid_tnpoint_npoint(temp, np);
}

EMSCRIPTEN_KEEPALIVE
int same_rid_tnpoint_tnpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) same_rid_tnpoint_tnpoint(temp1, temp2);
}


/* === meos_pointcloud.h === */

EMSCRIPTEN_KEEPALIVE
Pcpoint * pcpoint_hex_in_w(const char * str) {
  return pcpoint_hex_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * pcpoint_hex_out_w(const Pcpoint * pt, int maxdd, size_t * size_out) {
  return pcpoint_hex_out(pt, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * pcpoint_as_hexwkb_w(const Pcpoint * pt, uint8 variant, size_t * size_out) {
  return pcpoint_as_hexwkb(pt, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * pcpoint_as_wkb_w(const Pcpoint * pt, uint8 variant, size_t * size_out) {
  return pcpoint_as_wkb(pt, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
Pcpoint * pcpoint_from_hexwkb_w(const char * hexwkb) {
  return pcpoint_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
Pcpoint * pcpoint_from_wkb_w(const uint8 * wkb, size_t size) {
  return pcpoint_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
Pcpoint * pcpoint_make_w(uint32 pcid, const double * values, int count) {
  return pcpoint_make(pcid, values, count);
}

EMSCRIPTEN_KEEPALIVE
Pcpoint * pcpoint_copy_w(const Pcpoint * pt) {
  return pcpoint_copy(pt);
}

EMSCRIPTEN_KEEPALIVE
uint32 pcpoint_get_pcid_w(const Pcpoint * pt) {
  return pcpoint_get_pcid(pt);
}

EMSCRIPTEN_KEEPALIVE
int32 pcpoint_srid_w(const Pcpoint * pt) {
  return pcpoint_srid(pt);
}

EMSCRIPTEN_KEEPALIVE
uint32 pcpoint_hash_w(const Pcpoint * pt) {
  return pcpoint_hash(pt);
}

EMSCRIPTEN_KEEPALIVE
uint64 pcpoint_hash_extended_w(const Pcpoint * pt, uint64 seed) {
  return pcpoint_hash_extended(pt, seed);
}

EMSCRIPTEN_KEEPALIVE
int pcpoint_mem_size_w(const Pcpoint * pt) {
  return pcpoint_mem_size(pt);
}

EMSCRIPTEN_KEEPALIVE
int pcpoint_get_x_w(const Pcpoint * pt, double *_out) {
  double r;
  if (!pcpoint_get_x(pt, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int pcpoint_get_y_w(const Pcpoint * pt, double *_out) {
  double r;
  if (!pcpoint_get_y(pt, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int pcpoint_get_z_w(const Pcpoint * pt, double *_out) {
  double r;
  if (!pcpoint_get_z(pt, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int pcpoint_get_dim_w(const Pcpoint * pt, const char * name, double *_out) {
  double r;
  if (!pcpoint_get_dim(pt, name, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
TPCBox * pcpoint_to_tpcbox_w(const Pcpoint * pt) {
  return pcpoint_to_tpcbox(pt);
}

EMSCRIPTEN_KEEPALIVE
Pcpoint * pcpoint_transform_w(const Pcpoint * pt, uint32 pcid) {
  return pcpoint_transform(pt, pcid);
}

EMSCRIPTEN_KEEPALIVE
PCSCHEMA * meos_pc_schema_w(uint32 pcid) {
  return meos_pc_schema(pcid);
}

EMSCRIPTEN_KEEPALIVE
void meos_pc_schema_register_w(uint32 pcid, PCSCHEMA * schema) {
  meos_pc_schema_register(pcid, schema);
}

EMSCRIPTEN_KEEPALIVE
PCSCHEMA * meos_pc_schema_from_dims_w(uint32 pcid, int32 srid, const char * compression, const PCDimensionSpec * dims, int ndims) {
  return meos_pc_schema_from_dims(pcid, srid, compression, dims, ndims);
}

EMSCRIPTEN_KEEPALIVE
int meos_pc_schema_register_dims_w(uint32 pcid, int32 srid, const char * compression, const PCDimensionSpec * dims, int ndims) {
  return (int) meos_pc_schema_register_dims(pcid, srid, compression, dims, ndims);
}

EMSCRIPTEN_KEEPALIVE
void meos_pc_schema_register_xml_w(uint32 pcid, PCSCHEMA * schema, const char * xml_text) {
  meos_pc_schema_register_xml(pcid, schema, xml_text);
}

EMSCRIPTEN_KEEPALIVE
const char * meos_pc_schema_xml_w(uint32 pcid) {
  return meos_pc_schema_xml(pcid);
}

EMSCRIPTEN_KEEPALIVE
void meos_pc_schema_clear_w() {
  meos_pc_schema_clear();
}

EMSCRIPTEN_KEEPALIVE
int32 meos_pc_schema_srid_w(uint32 pcid) {
  return meos_pc_schema_srid(pcid);
}

EMSCRIPTEN_KEEPALIVE
const char * meos_pc_schema_compression_w(uint32 pcid) {
  return meos_pc_schema_compression(pcid);
}

EMSCRIPTEN_KEEPALIVE
int32 meos_pc_schema_ndims_w(uint32 pcid) {
  return meos_pc_schema_ndims(pcid);
}

EMSCRIPTEN_KEEPALIVE
void meos_set_pointcloud_schemas_xml_w(const char * path) {
  meos_set_pointcloud_schemas_xml(path);
}

EMSCRIPTEN_KEEPALIVE
void meos_initialize_pointcloud_w() {
  meos_initialize_pointcloud();
}

EMSCRIPTEN_KEEPALIVE
RTree * rtree_create_tpcbox_w() {
  return rtree_create_tpcbox();
}

EMSCRIPTEN_KEEPALIVE
SPTree * sptree_create_tpcbox_w(SPTreeKind kind) {
  return sptree_create_tpcbox(kind);
}

EMSCRIPTEN_KEEPALIVE
int rtree_insert_tpcbox_w(RTree * rtree, const TPCBox * bbox, int64 id) {
  return (int) rtree_insert_tpcbox(rtree, bbox, id);
}

EMSCRIPTEN_KEEPALIVE
int rtree_load_tpcbox_w(RTree * rtree, const TPCBox * boxes, const int64 * ids, int count) {
  return (int) rtree_load_tpcbox(rtree, boxes, ids, count);
}

EMSCRIPTEN_KEEPALIVE
int rtree_search_tpcbox_w(const RTree * rtree, IndexSearchOp op, const TPCBox * query, MeosArray * result) {
  return rtree_search_tpcbox(rtree, op, query, result);
}

EMSCRIPTEN_KEEPALIVE
RTreeNNCursor * rtree_nn_cursor_open_tpcbox_w(const RTree * rtree, const TPCBox * query) {
  return rtree_nn_cursor_open_tpcbox(rtree, query);
}

EMSCRIPTEN_KEEPALIVE
int sptree_insert_tpcbox_w(SPTree * sptree, const TPCBox * bbox, int64 id) {
  return (int) sptree_insert_tpcbox(sptree, bbox, id);
}

EMSCRIPTEN_KEEPALIVE
int sptree_load_tpcbox_w(SPTree * sptree, const TPCBox * boxes, const int64 * ids, int count) {
  return (int) sptree_load_tpcbox(sptree, boxes, ids, count);
}

EMSCRIPTEN_KEEPALIVE
int sptree_search_tpcbox_w(const SPTree * sptree, IndexSearchOp op, const TPCBox * query, MeosArray * result) {
  return sptree_search_tpcbox(sptree, op, query, result);
}

EMSCRIPTEN_KEEPALIVE
SPNNCursor * sptree_nn_cursor_open_tpcbox_w(const SPTree * sptree, const TPCBox * query) {
  return sptree_nn_cursor_open_tpcbox(sptree, query);
}

EMSCRIPTEN_KEEPALIVE
int pcpoint_cmp_w(const Pcpoint * pt1, const Pcpoint * pt2) {
  return pcpoint_cmp(pt1, pt2);
}

EMSCRIPTEN_KEEPALIVE
int pcpoint_eq_w(const Pcpoint * pt1, const Pcpoint * pt2) {
  return (int) pcpoint_eq(pt1, pt2);
}

EMSCRIPTEN_KEEPALIVE
int pcpoint_ne_w(const Pcpoint * pt1, const Pcpoint * pt2) {
  return (int) pcpoint_ne(pt1, pt2);
}

EMSCRIPTEN_KEEPALIVE
int pcpoint_lt_w(const Pcpoint * pt1, const Pcpoint * pt2) {
  return (int) pcpoint_lt(pt1, pt2);
}

EMSCRIPTEN_KEEPALIVE
int pcpoint_le_w(const Pcpoint * pt1, const Pcpoint * pt2) {
  return (int) pcpoint_le(pt1, pt2);
}

EMSCRIPTEN_KEEPALIVE
int pcpoint_gt_w(const Pcpoint * pt1, const Pcpoint * pt2) {
  return (int) pcpoint_gt(pt1, pt2);
}

EMSCRIPTEN_KEEPALIVE
int pcpoint_ge_w(const Pcpoint * pt1, const Pcpoint * pt2) {
  return (int) pcpoint_ge(pt1, pt2);
}

EMSCRIPTEN_KEEPALIVE
Pcpatch * pcpatch_hex_in_w(const char * str) {
  return pcpatch_hex_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * pcpatch_hex_out_w(const Pcpatch * pa, int maxdd, size_t * size_out) {
  return pcpatch_hex_out(pa, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * pcpatch_as_hexwkb_w(const Pcpatch * pa, uint8 variant, size_t * size_out) {
  return pcpatch_as_hexwkb(pa, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * pcpatch_as_wkb_w(const Pcpatch * pa, uint8 variant, size_t * size_out) {
  return pcpatch_as_wkb(pa, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
Pcpatch * pcpatch_from_hexwkb_w(const char * hexwkb) {
  return pcpatch_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
Pcpatch * pcpatch_from_wkb_w(const uint8 * wkb, size_t size) {
  return pcpatch_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
Pcpatch * pcpatch_make_w(const Pcpoint ** points, int count) {
  return pcpatch_make(points, count);
}

EMSCRIPTEN_KEEPALIVE
Pcpatch * pcpatch_make_coords_w(uint32 pcid, const double * values, int count) {
  return pcpatch_make_coords(pcid, values, count);
}

EMSCRIPTEN_KEEPALIVE
Pcpatch * pcpatch_copy_w(const Pcpatch * pa) {
  return pcpatch_copy(pa);
}

EMSCRIPTEN_KEEPALIVE
uint32 pcpatch_get_pcid_w(const Pcpatch * pa) {
  return pcpatch_get_pcid(pa);
}

EMSCRIPTEN_KEEPALIVE
int32 pcpatch_srid_w(const Pcpatch * pa) {
  return pcpatch_srid(pa);
}

EMSCRIPTEN_KEEPALIVE
uint32 pcpatch_num_points_w(const Pcpatch * pa) {
  return pcpatch_num_points(pa);
}

EMSCRIPTEN_KEEPALIVE
Pcpoint * pcpatch_point_n_w(const Pcpatch * pa, int n) {
  return pcpatch_point_n(pa, n);
}

EMSCRIPTEN_KEEPALIVE
Pcpoint ** pcpatch_points_w(const Pcpatch * pa, int * count) {
  return pcpatch_points(pa, count);
}

EMSCRIPTEN_KEEPALIVE
uint32 pcpatch_hash_w(const Pcpatch * pa) {
  return pcpatch_hash(pa);
}

EMSCRIPTEN_KEEPALIVE
uint64 pcpatch_hash_extended_w(const Pcpatch * pa, uint64 seed) {
  return pcpatch_hash_extended(pa, seed);
}

EMSCRIPTEN_KEEPALIVE
int pcpatch_mem_size_w(const Pcpatch * pa) {
  return pcpatch_mem_size(pa);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * pcpatch_to_geom_w(const Pcpatch * pa) {
  return pcpatch_to_geom(pa);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * pcpatch_to_geog_w(const Pcpatch * pa) {
  return pcpatch_to_geog(pa);
}

EMSCRIPTEN_KEEPALIVE
Pcpatch * pcpatch_transform_w(const Pcpatch * pa, uint32 pcid) {
  return pcpatch_transform(pa, pcid);
}

EMSCRIPTEN_KEEPALIVE
int pcpatch_cmp_w(const Pcpatch * pa1, const Pcpatch * pa2) {
  return pcpatch_cmp(pa1, pa2);
}

EMSCRIPTEN_KEEPALIVE
int pcpatch_eq_w(const Pcpatch * pa1, const Pcpatch * pa2) {
  return (int) pcpatch_eq(pa1, pa2);
}

EMSCRIPTEN_KEEPALIVE
int pcpatch_ne_w(const Pcpatch * pa1, const Pcpatch * pa2) {
  return (int) pcpatch_ne(pa1, pa2);
}

EMSCRIPTEN_KEEPALIVE
int pcpatch_lt_w(const Pcpatch * pa1, const Pcpatch * pa2) {
  return (int) pcpatch_lt(pa1, pa2);
}

EMSCRIPTEN_KEEPALIVE
int pcpatch_le_w(const Pcpatch * pa1, const Pcpatch * pa2) {
  return (int) pcpatch_le(pa1, pa2);
}

EMSCRIPTEN_KEEPALIVE
int pcpatch_gt_w(const Pcpatch * pa1, const Pcpatch * pa2) {
  return (int) pcpatch_gt(pa1, pa2);
}

EMSCRIPTEN_KEEPALIVE
int pcpatch_ge_w(const Pcpatch * pa1, const Pcpatch * pa2) {
  return (int) pcpatch_ge(pa1, pa2);
}

EMSCRIPTEN_KEEPALIVE
Set * pcpointset_in_w(const char * str) {
  return pcpointset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * pcpointset_make_w(Pcpoint ** values, int count) {
  return pcpointset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Set * pcpoint_to_set_w(const Pcpoint * pt) {
  return pcpoint_to_set(pt);
}

EMSCRIPTEN_KEEPALIVE
Pcpoint * pcpointset_start_value_w(const Set * s) {
  return pcpointset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
Pcpoint * pcpointset_end_value_w(const Set * s) {
  return pcpointset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
int pcpointset_value_n_w(const Set * s, int n, Pcpoint * *_out) {
  Pcpoint * r;
  if (!pcpointset_value_n(s, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Pcpoint ** pcpointset_values_w(const Set * s, int * count) {
  return pcpointset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_pcpoint_w(const Set * s, Pcpoint * pt) {
  return (int) contains_set_pcpoint(s, pt);
}

EMSCRIPTEN_KEEPALIVE
int contained_pcpoint_set_w(const Pcpoint * pt, const Set * s) {
  return (int) contained_pcpoint_set(pt, s);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_pcpoint_set_w(const Pcpoint * pt, const Set * s) {
  return intersection_pcpoint_set(pt, s);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_pcpoint_w(const Set * s, const Pcpoint * pt) {
  return intersection_set_pcpoint(s, pt);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_pcpoint_set_w(const Pcpoint * pt, const Set * s) {
  return minus_pcpoint_set(pt, s);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_pcpoint_w(const Set * s, const Pcpoint * pt) {
  return minus_set_pcpoint(s, pt);
}

EMSCRIPTEN_KEEPALIVE
Set * union_pcpoint_set_w(const Pcpoint * pt, const Set * s) {
  return union_pcpoint_set(pt, s);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_pcpoint_w(const Set * s, const Pcpoint * pt) {
  return union_set_pcpoint(s, pt);
}

EMSCRIPTEN_KEEPALIVE
Set * pcpoint_union_transfn_w(Set * state, const Pcpoint * pt) {
  return pcpoint_union_transfn(state, pt);
}

EMSCRIPTEN_KEEPALIVE
Set * pcpatchset_in_w(const char * str) {
  return pcpatchset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * pcpatchset_make_w(Pcpatch ** values, int count) {
  return pcpatchset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Set * pcpatch_to_set_w(const Pcpatch * pa) {
  return pcpatch_to_set(pa);
}

EMSCRIPTEN_KEEPALIVE
Pcpatch * pcpatchset_start_value_w(const Set * s) {
  return pcpatchset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
Pcpatch * pcpatchset_end_value_w(const Set * s) {
  return pcpatchset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
int pcpatchset_value_n_w(const Set * s, int n, Pcpatch * *_out) {
  Pcpatch * r;
  if (!pcpatchset_value_n(s, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Pcpatch ** pcpatchset_values_w(const Set * s, int * count) {
  return pcpatchset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_pcpatch_w(const Set * s, Pcpatch * pa) {
  return (int) contains_set_pcpatch(s, pa);
}

EMSCRIPTEN_KEEPALIVE
int contained_pcpatch_set_w(const Pcpatch * pa, const Set * s) {
  return (int) contained_pcpatch_set(pa, s);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_pcpatch_set_w(const Pcpatch * pa, const Set * s) {
  return intersection_pcpatch_set(pa, s);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_pcpatch_w(const Set * s, const Pcpatch * pa) {
  return intersection_set_pcpatch(s, pa);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_pcpatch_set_w(const Pcpatch * pa, const Set * s) {
  return minus_pcpatch_set(pa, s);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_pcpatch_w(const Set * s, const Pcpatch * pa) {
  return minus_set_pcpatch(s, pa);
}

EMSCRIPTEN_KEEPALIVE
Set * union_pcpatch_set_w(const Pcpatch * pa, const Set * s) {
  return union_pcpatch_set(pa, s);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_pcpatch_w(const Set * s, const Pcpatch * pa) {
  return union_set_pcpatch(s, pa);
}

EMSCRIPTEN_KEEPALIVE
Set * pcpatch_union_transfn_w(Set * state, const Pcpatch * pa) {
  return pcpatch_union_transfn(state, pa);
}

EMSCRIPTEN_KEEPALIVE
Set * pointcloudset_transform_w(const Set * s, uint32 pcid) {
  return pointcloudset_transform(s, pcid);
}

EMSCRIPTEN_KEEPALIVE
uint8 * tpcbox_as_ewkb_w(const TPCBox * bbox, uint8 variant, size_t * size_out) {
  return tpcbox_as_ewkb(bbox, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * tpcbox_as_hexewkb_w(const TPCBox * bbox, uint8 variant, size_t * size_out) {
  return tpcbox_as_hexewkb(bbox, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * tpcbox_as_hexwkb_w(const TPCBox * bbox, uint8 variant, size_t * size_out) {
  return tpcbox_as_hexwkb(bbox, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * tpcbox_as_wkb_w(const TPCBox * bbox, uint8 variant, size_t * size_out) {
  return tpcbox_as_wkb(bbox, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpcbox_from_hexwkb_w(const char * hexwkb) {
  return tpcbox_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpcbox_from_wkb_w(const uint8 * wkb, size_t size) {
  return tpcbox_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
char * tpcbox_as_text_w(const TPCBox * bbox, int maxdd, size_t * size_out) {
  return tpcbox_as_text(bbox, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpcbox_in_w(const char * str) {
  return tpcbox_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * tpcbox_out_w(const TPCBox * bbox, int maxdd, size_t * size_out) {
  return tpcbox_out(bbox, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpcbox_make_w(int hasx, int hasz, int geodetic, uint32 pcid, double xmin, double xmax, double ymin, double ymax, double zmin, double zmax, const Span * period) {
  return tpcbox_make((bool) hasx, (bool) hasz, (bool) geodetic, pcid, xmin, xmax, ymin, ymax, zmin, zmax, period);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpcbox_copy_w(const TPCBox * bbox) {
  return tpcbox_copy(bbox);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * pcpatch_to_tpcbox_w(const Pcpatch * pa) {
  return pcpatch_to_tpcbox(pa);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpointcloud_to_tpcbox_w(const Temporal * temp) {
  return tpointcloud_to_tpcbox(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpointcloud_transform_w(const Temporal * temp, uint32 pcid) {
  return tpointcloud_transform(temp, pcid);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpointcloud_tpcboxes_w(const Temporal * temp, int * count) {
  return tpointcloud_tpcboxes(temp, count);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpointcloud_split_n_tpcboxes_w(const Temporal * temp, int box_count, int * count) {
  return tpointcloud_split_n_tpcboxes(temp, box_count, count);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpointcloud_split_each_n_tpcboxes_w(const Temporal * temp, int elem_count, int * count) {
  return tpointcloud_split_each_n_tpcboxes(temp, elem_count, count);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpointcloud_merge_n_tpcboxes_w(const Temporal * temp, int box_count, int * count) {
  return tpointcloud_merge_n_tpcboxes(temp, box_count, count);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpointcloud_merge_query_tpcboxes_w(const Temporal * temp, const TPCBox * query, int * count) {
  return tpointcloud_merge_query_tpcboxes(temp, query, count);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpointcloud_merge_each_n_tpcboxes_w(const Temporal * temp, int elem_count, int * count) {
  return tpointcloud_merge_each_n_tpcboxes(temp, elem_count, count);
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_hasx_w(const TPCBox * bbox) {
  return (int) tpcbox_hasx(bbox);
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_hasz_w(const TPCBox * bbox) {
  return (int) tpcbox_hasz(bbox);
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_hast_w(const TPCBox * bbox) {
  return (int) tpcbox_hast(bbox);
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_geodetic_w(const TPCBox * bbox) {
  return (int) tpcbox_geodetic(bbox);
}

EMSCRIPTEN_KEEPALIVE
double tpcbox_xmin_w(const TPCBox * bbox) {
  double r;
  if (!tpcbox_xmin(bbox, &r)) return 0.0;
  return r;
}

EMSCRIPTEN_KEEPALIVE
double tpcbox_xmax_w(const TPCBox * bbox) {
  double r;
  if (!tpcbox_xmax(bbox, &r)) return 0.0;
  return r;
}

EMSCRIPTEN_KEEPALIVE
double tpcbox_ymin_w(const TPCBox * bbox) {
  double r;
  if (!tpcbox_ymin(bbox, &r)) return 0.0;
  return r;
}

EMSCRIPTEN_KEEPALIVE
double tpcbox_ymax_w(const TPCBox * bbox) {
  double r;
  if (!tpcbox_ymax(bbox, &r)) return 0.0;
  return r;
}

EMSCRIPTEN_KEEPALIVE
double tpcbox_zmin_w(const TPCBox * bbox) {
  double r;
  if (!tpcbox_zmin(bbox, &r)) return 0.0;
  return r;
}

EMSCRIPTEN_KEEPALIVE
double tpcbox_zmax_w(const TPCBox * bbox) {
  double r;
  if (!tpcbox_zmax(bbox, &r)) return 0.0;
  return r;
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_tmin_w(const TPCBox * bbox, long long *_out) {
  TimestampTz r;
  if (!tpcbox_tmin(bbox, &r)) return 0;
  *_out = (long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_tmin_inc_w(const TPCBox * bbox, int *_out) {
  bool r;
  if (!tpcbox_tmin_inc(bbox, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_tmax_w(const TPCBox * bbox, long long *_out) {
  TimestampTz r;
  if (!tpcbox_tmax(bbox, &r)) return 0;
  *_out = (long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_tmax_inc_w(const TPCBox * bbox, int *_out) {
  bool r;
  if (!tpcbox_tmax_inc(bbox, &r)) return 0;
  *_out = (int) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int32 tpcbox_srid_w(const TPCBox * bbox) {
  return tpcbox_srid(bbox);
}

EMSCRIPTEN_KEEPALIVE
uint32 tpcbox_pcid_w(const TPCBox * bbox) {
  return tpcbox_pcid(bbox);
}

EMSCRIPTEN_KEEPALIVE
STBox * tpcbox_to_stbox_w(const TPCBox * bbox) {
  return tpcbox_to_stbox(bbox);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpcbox_round_w(const TPCBox * bbox, int maxdd) {
  return tpcbox_round(bbox, maxdd);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpcbox_transform_w(const TPCBox * bbox, uint32 pcid) {
  return tpcbox_transform(bbox, pcid);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * union_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2, int strict) {
  return union_tpcbox_tpcbox(box1, box2, (bool) strict);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * intersection_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return intersection_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int contains_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) contains_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int contained_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) contained_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) overlaps_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int same_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) same_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) adjacent_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_cmp_w(const TPCBox * box1, const TPCBox * box2) {
  return tpcbox_cmp(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_eq_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) tpcbox_eq(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_ne_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) tpcbox_ne(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
uint8 * tpcbox_sortkey_w(const TPCBox * bbox, size_t * size) {
  return tpcbox_sortkey(bbox, size);
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_lt_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) tpcbox_lt(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_le_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) tpcbox_le(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_gt_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) tpcbox_gt(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int tpcbox_ge_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) tpcbox_ge(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int left_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) left_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overleft_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) overleft_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int right_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) right_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overright_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) overright_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int below_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) below_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overbelow_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) overbelow_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int above_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) above_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overabove_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) overabove_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int front_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) front_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overfront_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) overfront_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int back_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) back_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overback_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) overback_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int before_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) before_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) overbefore_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int after_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) after_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return (int) overafter_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpoint_in_w(const char * str) {
  return tpcpoint_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpoint_from_mfjson_w(const char * mfjson) {
  return tpcpoint_from_mfjson(mfjson);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpatch_in_w(const char * str) {
  return tpcpatch_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpatch_from_mfjson_w(const char * mfjson) {
  return tpcpatch_from_mfjson(mfjson);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpoint_to_tgeompoint_w(const Temporal * temp) {
  return tpcpoint_to_tgeompoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpoint_to_tgeogpoint_w(const Temporal * temp) {
  return tpcpoint_to_tgeogpoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpatch_to_tgeometry_w(const Temporal * temp) {
  return tpcpatch_to_tgeometry(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpatch_to_tgeography_w(const Temporal * temp) {
  return tpcpatch_to_tgeography(temp);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tpcpointinst_make_w(const Pcpoint * pt, long long t) {
  return tpcpointinst_make(pt, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tpcpointseq_from_base_tstzset_w(const Pcpoint * pt, const Set * s) {
  return tpcpointseq_from_base_tstzset(pt, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tpcpointseq_from_base_tstzspan_w(const Pcpoint * pt, const Span * sp, interpType interp) {
  return tpcpointseq_from_base_tstzspan(pt, sp, interp);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tpcpointseqset_from_base_tstzspanset_w(const Pcpoint * pt, const SpanSet * ss, interpType interp) {
  return tpcpointseqset_from_base_tstzspanset(pt, ss, interp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpoint_from_base_temp_w(const Pcpoint * pt, const Temporal * temp) {
  return tpcpoint_from_base_temp(pt, temp);
}

EMSCRIPTEN_KEEPALIVE
Pcpoint * tpcpoint_start_value_w(const Temporal * temp) {
  return tpcpoint_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
Pcpoint * tpcpoint_end_value_w(const Temporal * temp) {
  return tpcpoint_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
Pcpoint * tpcpoint_value_w(const Temporal * temp) {
  return tpcpoint_value(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpoint_get_x_w(const Temporal * temp) {
  return tpcpoint_get_x(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpoint_get_y_w(const Temporal * temp) {
  return tpcpoint_get_y(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpoint_get_z_w(const Temporal * temp) {
  return tpcpoint_get_z(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpoint_get_dim_w(const Temporal * temp, const char * name) {
  return tpcpoint_get_dim(temp, name);
}

EMSCRIPTEN_KEEPALIVE
int tpcpoint_value_n_w(const Temporal * temp, int n, Pcpoint * *_out) {
  Pcpoint * r;
  if (!tpcpoint_value_n(temp, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Pcpoint ** tpcpoint_values_w(const Temporal * temp, int * count) {
  return tpcpoint_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** tpcpoint_unnest_w(const Temporal * temp, Pcpoint *** values, int * count) {
  return tpcpoint_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
int tpcpoint_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, Pcpoint * *_out) {
  Pcpoint * r;
  if (!tpcpoint_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpoint_at_value_w(const Temporal * temp, const Pcpoint * pt) {
  return tpcpoint_at_value(temp, pt);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpoint_minus_value_w(const Temporal * temp, const Pcpoint * pt) {
  return tpcpoint_minus_value(temp, pt);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpoint_at_tpcbox_w(const Temporal * temp, const TPCBox * bbox, int border_inc) {
  return tpcpoint_at_tpcbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpoint_minus_tpcbox_w(const Temporal * temp, const TPCBox * bbox, int border_inc) {
  return tpcpoint_minus_tpcbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
uint32 tpcpoint_pcid_w(const Temporal * temp) {
  return tpcpoint_pcid(temp);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tpcpatchinst_make_w(const Pcpatch * pa, long long t) {
  return tpcpatchinst_make(pa, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tpcpatchseq_from_base_tstzset_w(const Pcpatch * pa, const Set * s) {
  return tpcpatchseq_from_base_tstzset(pa, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tpcpatchseq_from_base_tstzspan_w(const Pcpatch * pa, const Span * sp) {
  return tpcpatchseq_from_base_tstzspan(pa, sp);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tpcpatchseqset_from_base_tstzspanset_w(const Pcpatch * pa, const SpanSet * ss) {
  return tpcpatchseqset_from_base_tstzspanset(pa, ss);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpatch_from_base_temp_w(const Pcpatch * pa, const Temporal * temp) {
  return tpcpatch_from_base_temp(pa, temp);
}

EMSCRIPTEN_KEEPALIVE
Pcpatch * tpcpatch_start_value_w(const Temporal * temp) {
  return tpcpatch_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
Pcpatch * tpcpatch_end_value_w(const Temporal * temp) {
  return tpcpatch_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
Pcpatch * tpcpatch_value_w(const Temporal * temp) {
  return tpcpatch_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tpcpatch_value_n_w(const Temporal * temp, int n, Pcpatch * *_out) {
  Pcpatch * r;
  if (!tpcpatch_value_n(temp, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Pcpatch ** tpcpatch_values_w(const Temporal * temp, int * count) {
  return tpcpatch_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** tpcpatch_unnest_w(const Temporal * temp, Pcpatch *** values, int * count) {
  return tpcpatch_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
int tpcpatch_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, Pcpatch * *_out) {
  Pcpatch * r;
  if (!tpcpatch_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpatch_at_value_w(const Temporal * temp, const Pcpatch * pa) {
  return tpcpatch_at_value(temp, pa);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpatch_minus_value_w(const Temporal * temp, const Pcpatch * pa) {
  return tpcpatch_minus_value(temp, pa);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpatch_at_tpcbox_w(const Temporal * temp, const TPCBox * bbox, int border_inc) {
  return tpcpatch_at_tpcbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpatch_minus_tpcbox_w(const Temporal * temp, const TPCBox * bbox, int border_inc) {
  return tpcpatch_minus_tpcbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpatch_at_tpcbox_fine_w(const Temporal * temp, const TPCBox * bbox, int border_inc) {
  return tpcpatch_at_tpcbox_fine(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpatch_minus_tpcbox_fine_w(const Temporal * temp, const TPCBox * bbox, int border_inc) {
  return tpcpatch_minus_tpcbox_fine(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpatch_at_geometry_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tpcpatch_at_geometry(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpcpatch_minus_geometry_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tpcpatch_minus_geometry(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
uint32 tpcpatch_pcid_w(const Temporal * temp) {
  return tpcpatch_pcid(temp);
}

EMSCRIPTEN_KEEPALIVE
uint32 tpcpatch_start_num_points_w(const Temporal * temp) {
  return tpcpatch_start_num_points(temp);
}

EMSCRIPTEN_KEEPALIVE
uint32 tpcpatch_end_num_points_w(const Temporal * temp) {
  return tpcpatch_end_num_points(temp);
}

EMSCRIPTEN_KEEPALIVE
int64 tpcpatch_num_points_w(const Temporal * temp) {
  return tpcpatch_num_points(temp);
}

EMSCRIPTEN_KEEPALIVE
Pcpoint ** tpcpatch_points_w(const Temporal * temp, TimestampTz ** times, int * count) {
  return tpcpatch_points(temp, times, count);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tpcpatch_swath_w(const Temporal * temp, const Interval * maxt) {
  return tpcpatch_swath(temp, maxt);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_pcpoint_tpcpoint_w(const Pcpoint * pt, const Temporal * temp) {
  return ever_eq_pcpoint_tpcpoint(pt, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tpcpoint_pcpoint_w(const Temporal * temp, const Pcpoint * pt) {
  return ever_eq_tpcpoint_pcpoint(temp, pt);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tpcpoint_tpcpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_eq_tpcpoint_tpcpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_pcpoint_tpcpoint_w(const Pcpoint * pt, const Temporal * temp) {
  return ever_ne_pcpoint_tpcpoint(pt, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tpcpoint_pcpoint_w(const Temporal * temp, const Pcpoint * pt) {
  return ever_ne_tpcpoint_pcpoint(temp, pt);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tpcpoint_tpcpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ne_tpcpoint_tpcpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_pcpoint_tpcpoint_w(const Pcpoint * pt, const Temporal * temp) {
  return always_eq_pcpoint_tpcpoint(pt, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tpcpoint_pcpoint_w(const Temporal * temp, const Pcpoint * pt) {
  return always_eq_tpcpoint_pcpoint(temp, pt);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tpcpoint_tpcpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return always_eq_tpcpoint_tpcpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_pcpoint_tpcpoint_w(const Pcpoint * pt, const Temporal * temp) {
  return always_ne_pcpoint_tpcpoint(pt, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tpcpoint_pcpoint_w(const Temporal * temp, const Pcpoint * pt) {
  return always_ne_tpcpoint_pcpoint(temp, pt);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tpcpoint_tpcpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ne_tpcpoint_tpcpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tpcbox_tpcpoint_w(const TPCBox * bbox, const Temporal * temp) {
  return ever_overlaps_tpcbox_tpcpoint(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tpcpoint_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return ever_overlaps_tpcpoint_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tpcbox_tpcpoint_w(const TPCBox * bbox, const Temporal * temp) {
  return always_overlaps_tpcbox_tpcpoint(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tpcpoint_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return always_overlaps_tpcpoint_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_pcpatch_tpcpatch_w(const Pcpatch * pa, const Temporal * temp) {
  return ever_eq_pcpatch_tpcpatch(pa, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tpcpatch_pcpatch_w(const Temporal * temp, const Pcpatch * pa) {
  return ever_eq_tpcpatch_pcpatch(temp, pa);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tpcpatch_tpcpatch_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_eq_tpcpatch_tpcpatch(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_pcpatch_tpcpatch_w(const Pcpatch * pa, const Temporal * temp) {
  return ever_ne_pcpatch_tpcpatch(pa, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tpcpatch_pcpatch_w(const Temporal * temp, const Pcpatch * pa) {
  return ever_ne_tpcpatch_pcpatch(temp, pa);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tpcpatch_tpcpatch_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ne_tpcpatch_tpcpatch(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_pcpatch_tpcpatch_w(const Pcpatch * pa, const Temporal * temp) {
  return always_eq_pcpatch_tpcpatch(pa, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tpcpatch_pcpatch_w(const Temporal * temp, const Pcpatch * pa) {
  return always_eq_tpcpatch_pcpatch(temp, pa);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tpcpatch_tpcpatch_w(const Temporal * temp1, const Temporal * temp2) {
  return always_eq_tpcpatch_tpcpatch(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_pcpatch_tpcpatch_w(const Pcpatch * pa, const Temporal * temp) {
  return always_ne_pcpatch_tpcpatch(pa, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tpcpatch_pcpatch_w(const Temporal * temp, const Pcpatch * pa) {
  return always_ne_tpcpatch_pcpatch(temp, pa);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tpcpatch_tpcpatch_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ne_tpcpatch_tpcpatch(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tpcbox_tpcpatch_w(const TPCBox * bbox, const Temporal * temp) {
  return ever_overlaps_tpcbox_tpcpatch(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tpcpatch_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return ever_overlaps_tpcpatch_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tpcbox_tpcpatch_w(const TPCBox * bbox, const Temporal * temp) {
  return always_overlaps_tpcbox_tpcpatch(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tpcpatch_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return always_overlaps_tpcpatch_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_pcpoint_tpcpoint_w(const Pcpoint * pt, const Temporal * temp) {
  return teq_pcpoint_tpcpoint(pt, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_tpcpoint_pcpoint_w(const Temporal * temp, const Pcpoint * pt) {
  return teq_tpcpoint_pcpoint(temp, pt);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_pcpoint_tpcpoint_w(const Pcpoint * pt, const Temporal * temp) {
  return tne_pcpoint_tpcpoint(pt, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_tpcpoint_pcpoint_w(const Temporal * temp, const Pcpoint * pt) {
  return tne_tpcpoint_pcpoint(temp, pt);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_pcpatch_tpcpatch_w(const Pcpatch * pa, const Temporal * temp) {
  return teq_pcpatch_tpcpatch(pa, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_tpcpatch_pcpatch_w(const Temporal * temp, const Pcpatch * pa) {
  return teq_tpcpatch_pcpatch(temp, pa);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_pcpatch_tpcpatch_w(const Pcpatch * pa, const Temporal * temp) {
  return tne_pcpatch_tpcpatch(pa, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_tpcpatch_pcpatch_w(const Temporal * temp, const Pcpatch * pa) {
  return tne_tpcpatch_pcpatch(temp, pa);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) adjacent_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) adjacent_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int adjacent_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) adjacent_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int contained_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) contained_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int contained_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) contained_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contained_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) contained_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int contains_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) contains_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int contains_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) contains_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int contains_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) contains_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) overlaps_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) overlaps_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overlaps_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overlaps_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int same_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) same_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int same_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) same_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int same_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) same_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int left_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) left_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int left_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) left_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int left_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) left_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overleft_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) overleft_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overleft_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) overleft_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overleft_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overleft_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int right_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) right_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int right_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) right_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int right_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) right_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overright_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) overright_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overright_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) overright_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overright_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overright_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int below_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) below_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int below_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) below_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int below_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) below_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overbelow_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) overbelow_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overbelow_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) overbelow_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overbelow_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overbelow_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int above_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) above_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int above_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) above_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int above_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) above_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overabove_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) overabove_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overabove_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) overabove_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overabove_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overabove_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int front_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) front_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int front_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) front_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int front_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) front_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overfront_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) overfront_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overfront_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) overfront_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overfront_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overfront_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int back_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) back_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int back_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) back_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int back_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) back_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overback_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) overback_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overback_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) overback_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overback_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overback_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int before_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) before_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int before_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) before_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int before_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) before_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) overbefore_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) overbefore_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overbefore_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overbefore_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int after_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) after_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int after_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) after_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int after_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) after_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tpcbox_tpointcloud_w(const TPCBox * bbox, const Temporal * temp) {
  return (int) overafter_tpcbox_tpointcloud(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return (int) overafter_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int overafter_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return (int) overafter_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
double nad_tpcbox_tpcbox_w(const TPCBox * box1, const TPCBox * box2) {
  return nad_tpcbox_tpcbox(box1, box2);
}

EMSCRIPTEN_KEEPALIVE
double nad_tpointcloud_tpcbox_w(const Temporal * temp, const TPCBox * bbox) {
  return nad_tpointcloud_tpcbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
double nad_tpointcloud_tpointcloud_w(const Temporal * temp1, const Temporal * temp2) {
  return nad_tpointcloud_tpointcloud(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpc_extent_transfn_w(TPCBox * state, const Temporal * temp) {
  return tpc_extent_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
TPCBox * tpcbox_extent_transfn_w(TPCBox * state, const TPCBox * bbox) {
  return tpcbox_extent_transfn(state, bbox);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tpcpatch_tdensity_transfn_w(SkipList * state, const Temporal * temp) {
  return tpcpatch_tdensity_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
SkipList * tpcpatch_tnum_points_transfn_w(SkipList * state, const Temporal * temp) {
  return tpcpatch_tnum_points_transfn(state, temp);
}

EMSCRIPTEN_KEEPALIVE
int eintersects_tpcpoint_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return (int) eintersects_tpcpoint_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int eintersects_tpcpatch_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return (int) eintersects_tpcpatch_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
double nad_tpcpoint_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return nad_tpcpoint_geo(temp, gs);
}


/* === meos_pose.h === */

EMSCRIPTEN_KEEPALIVE
uint8 * pose_as_ewkb_w(const Pose * pose, uint8 variant, size_t * size_out) {
  return pose_as_ewkb(pose, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * pose_as_ewkt_w(const Pose * pose, int maxdd, size_t * size_out) {
  return pose_as_ewkt(pose, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * pose_as_hexewkb_w(const Pose * pose, uint8 variant, size_t * size_out) {
  return pose_as_hexewkb(pose, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * pose_as_hexwkb_w(const Pose * pose, uint8 variant, size_t * size_out) {
  return pose_as_hexwkb(pose, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * pose_as_text_w(const Pose * pose, int maxdd, size_t * size_out) {
  return pose_as_text(pose, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char ** posearr_as_ewkt_w(const Pose ** posearr, int count, int maxdd) {
  return posearr_as_ewkt(posearr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
char ** posearr_as_text_w(const Pose ** posearr, int count, int maxdd) {
  return posearr_as_text(posearr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
uint8 * pose_as_wkb_w(const Pose * pose, uint8 variant, size_t * size_out) {
  return pose_as_wkb(pose, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_from_wkb_w(const uint8 * wkb, size_t size) {
  return pose_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_from_hexwkb_w(const char * hexwkb) {
  return pose_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_from_text_w(const char * str) {
  return pose_from_text(str);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_in_w(const char * str) {
  return pose_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * pose_out_w(const Pose * pose, int maxdd, size_t * size_out) {
  return pose_out(pose, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_from_geopose_w(const char * json) {
  return pose_from_geopose(json);
}

EMSCRIPTEN_KEEPALIVE
char * pose_as_geopose_w(const Pose * pose, int conformance, int maxdd, size_t * size_out) {
  return pose_as_geopose(pose, conformance, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_from_geopose_w(const char * json) {
  return tpose_from_geopose(json);
}

EMSCRIPTEN_KEEPALIVE
char * tpose_as_geopose_w(const Temporal * temp, int conformance, int maxdd, size_t * size_out) {
  return tpose_as_geopose(temp, conformance, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * tpose_as_geopose_stream_header_w(const Temporal * temp, int maxdd, size_t * size_out) {
  return tpose_as_geopose_stream_header(temp, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * tpose_as_geopose_stream_element_w(const Temporal * temp, const TInstant * inst, int maxdd, size_t * size_out) {
  return tpose_as_geopose_stream_element(temp, inst, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * tpose_as_geopose_stream_w(const Temporal * temp, int maxdd, size_t * size_out) {
  return tpose_as_geopose_stream(temp, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
const GeoPoseFrame * geopose_frames_w(int * count) {
  return geopose_frames(count);
}

EMSCRIPTEN_KEEPALIVE
const GeoPoseFrame * geopose_frame_w(int32 frame_id) {
  return geopose_frame(frame_id);
}

EMSCRIPTEN_KEEPALIVE
char * geopose_frame_name_w(int32 frame_id, size_t * size_out) {
  return geopose_frame_name(frame_id, size_out);
}

EMSCRIPTEN_KEEPALIVE
int32 geopose_frame_srid_w(int32 frame_id) {
  return geopose_frame_srid(frame_id);
}

EMSCRIPTEN_KEEPALIVE
int geopose_frame_is_geographic_w(int32 frame_id) {
  return (int) geopose_frame_is_geographic(frame_id);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * pose_apply_geo_w(const Pose * pose, const GSERIALIZED * body) {
  return pose_apply_geo(pose, body);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_apply_geo_w(const Temporal * temp, const GSERIALIZED * body) {
  return tpose_apply_geo(temp, body);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_compose_pose_w(const Temporal * body, const Pose * frame) {
  return tpose_compose_pose(body, frame);
}

EMSCRIPTEN_KEEPALIVE
Temporal * pose_compose_tpose_w(const Pose * body, const Temporal * frame) {
  return pose_compose_tpose(body, frame);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_compose_tpose_w(const Temporal * body, const Temporal * frame) {
  return tpose_compose_tpose(body, frame);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_inverse_w(const Temporal * temp) {
  return tpose_inverse(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_rotate_w(const Temporal * temp, double angle, double x0, double y0) {
  return tpose_rotate(temp, angle, x0, y0);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_rotate_x_w(const Temporal * temp, double angle) {
  return tpose_rotate_x(temp, angle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_rotate_y_w(const Temporal * temp, double angle) {
  return tpose_rotate_y(temp, angle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_force2d_w(const Temporal * temp) {
  return tpose_force2d(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_rotate_z_w(const Temporal * temp, double angle) {
  return tpose_rotate_z(temp, angle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_translate_w(const Temporal * temp, double deltax, double deltay, double deltaz) {
  return tpose_translate(temp, deltax, deltay, deltaz);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_copy_w(const Pose * pose) {
  return pose_copy(pose);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_make_2d_w(double x, double y, double theta, int geodetic, int32 srid) {
  return pose_make_2d(x, y, theta, (bool) geodetic, srid);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_make_3d_w(double x, double y, double z, double W, double X, double Y, double Z, int geodetic, int32 srid) {
  return pose_make_3d(x, y, z, W, X, Y, Z, (bool) geodetic, srid);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_make_point2d_w(const GSERIALIZED * gs, double theta) {
  return pose_make_point2d(gs, theta);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_make_point3d_w(const GSERIALIZED * gs, double W, double X, double Y, double Z) {
  return pose_make_point3d(gs, W, X, Y, Z);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_make_point3d_ypr_w(const GSERIALIZED * gs, double yaw, double pitch, double roll) {
  return pose_make_point3d_ypr(gs, yaw, pitch, roll);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * pose_to_geog_w(const Pose * pose) {
  return pose_to_geog(pose);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * pose_to_point_w(const Pose * pose) {
  return pose_to_point(pose);
}

EMSCRIPTEN_KEEPALIVE
STBox * pose_to_stbox_w(const Pose * pose) {
  return pose_to_stbox(pose);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * posearr_points_w(const Pose ** posearr, int count) {
  return posearr_points(posearr, count);
}

EMSCRIPTEN_KEEPALIVE
uint32 pose_hash_w(const Pose * pose) {
  return pose_hash(pose);
}

EMSCRIPTEN_KEEPALIVE
uint64 pose_hash_extended_w(const Pose * pose, uint64 seed) {
  return pose_hash_extended(pose, seed);
}

EMSCRIPTEN_KEEPALIVE
int pose_mem_size_w(const Pose * pose) {
  return pose_mem_size(pose);
}

EMSCRIPTEN_KEEPALIVE
double * pose_quaternion_w(const Pose * pose, int * count) {
  return pose_quaternion(pose, count);
}

EMSCRIPTEN_KEEPALIVE
double * pose_ypr_w(const Pose * pose, int * count) {
  return pose_ypr(pose, count);
}

EMSCRIPTEN_KEEPALIVE
double pose_yaw_w(const Pose * pose) {
  return pose_yaw(pose);
}

EMSCRIPTEN_KEEPALIVE
double pose_pitch_w(const Pose * pose) {
  return pose_pitch(pose);
}

EMSCRIPTEN_KEEPALIVE
double pose_roll_w(const Pose * pose) {
  return pose_roll(pose);
}

EMSCRIPTEN_KEEPALIVE
double pose_angular_distance_w(const Pose * pose1, const Pose * pose2) {
  return pose_angular_distance(pose1, pose2);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_compose_w(const Pose * body, const Pose * frame) {
  return pose_compose(body, frame);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_inverse_w(const Pose * pose) {
  return pose_inverse(pose);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_normalize_w(const Pose * pose) {
  return pose_normalize(pose);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_round_w(const Pose * pose, int maxdd) {
  return pose_round(pose, maxdd);
}

EMSCRIPTEN_KEEPALIVE
Pose ** posearr_round_w(const Pose ** posearr, int count, int maxdd) {
  return posearr_round(posearr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_set_srid_w(const Pose * pose, int32 srid) {
  return pose_set_srid(pose, srid);
}

EMSCRIPTEN_KEEPALIVE
int32 pose_srid_w(const Pose * pose) {
  return pose_srid(pose);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_transform_w(const Pose * pose, int32 srid) {
  return pose_transform(pose, srid);
}

EMSCRIPTEN_KEEPALIVE
Pose * pose_transform_pipeline_w(const Pose * pose, const char * pipelinestr, int32 srid, int is_forward) {
  return pose_transform_pipeline(pose, pipelinestr, srid, (bool) is_forward);
}

EMSCRIPTEN_KEEPALIVE
STBox * pose_tstzspan_to_stbox_w(const Pose * pose, const Span * s) {
  return pose_tstzspan_to_stbox(pose, s);
}

EMSCRIPTEN_KEEPALIVE
STBox * pose_timestamptz_to_stbox_w(const Pose * pose, long long t) {
  return pose_timestamptz_to_stbox(pose, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
double distance_pose_geo_w(const Pose * pose, const GSERIALIZED * gs) {
  return distance_pose_geo(pose, gs);
}

EMSCRIPTEN_KEEPALIVE
double distance_pose_pose_w(const Pose * pose1, const Pose * pose2) {
  return distance_pose_pose(pose1, pose2);
}

EMSCRIPTEN_KEEPALIVE
double distance_pose_stbox_w(const Pose * pose, const STBox * bbox) {
  return distance_pose_stbox(pose, bbox);
}

EMSCRIPTEN_KEEPALIVE
int pose_cmp_w(const Pose * pose1, const Pose * pose2) {
  return pose_cmp(pose1, pose2);
}

EMSCRIPTEN_KEEPALIVE
int pose_eq_w(const Pose * pose1, const Pose * pose2) {
  return (int) pose_eq(pose1, pose2);
}

EMSCRIPTEN_KEEPALIVE
int pose_ge_w(const Pose * pose1, const Pose * pose2) {
  return (int) pose_ge(pose1, pose2);
}

EMSCRIPTEN_KEEPALIVE
int pose_gt_w(const Pose * pose1, const Pose * pose2) {
  return (int) pose_gt(pose1, pose2);
}

EMSCRIPTEN_KEEPALIVE
int pose_le_w(const Pose * pose1, const Pose * pose2) {
  return (int) pose_le(pose1, pose2);
}

EMSCRIPTEN_KEEPALIVE
int pose_lt_w(const Pose * pose1, const Pose * pose2) {
  return (int) pose_lt(pose1, pose2);
}

EMSCRIPTEN_KEEPALIVE
int pose_ne_w(const Pose * pose1, const Pose * pose2) {
  return (int) pose_ne(pose1, pose2);
}

EMSCRIPTEN_KEEPALIVE
Set * poseset_in_w(const char * str) {
  return poseset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * poseset_make_w(const Pose ** values, int count) {
  return poseset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Set * pose_to_set_w(const Pose * pose) {
  return pose_to_set(pose);
}

EMSCRIPTEN_KEEPALIVE
Pose * poseset_end_value_w(const Set * s) {
  return poseset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
Pose * poseset_start_value_w(const Set * s) {
  return poseset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int poseset_value_n_w(const Set * s, int n, Pose * *_out) {
  Pose * r;
  if (!poseset_value_n(s, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Pose ** poseset_values_w(const Set * s, int * count) {
  return poseset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
int contained_pose_set_w(const Pose * pose, const Set * s) {
  return (int) contained_pose_set(pose, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_pose_w(const Set * s, Pose * pose) {
  return (int) contains_set_pose(s, pose);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_pose_set_w(const Pose * pose, const Set * s) {
  return intersection_pose_set(pose, s);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_pose_w(const Set * s, const Pose * pose) {
  return intersection_set_pose(s, pose);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_pose_set_w(const Pose * pose, const Set * s) {
  return minus_pose_set(pose, s);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_pose_w(const Set * s, const Pose * pose) {
  return minus_set_pose(s, pose);
}

EMSCRIPTEN_KEEPALIVE
Set * pose_union_transfn_w(Set * state, const Pose * pose) {
  return pose_union_transfn(state, pose);
}

EMSCRIPTEN_KEEPALIVE
Set * union_pose_set_w(const Pose * pose, const Set * s) {
  return union_pose_set(pose, s);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_pose_w(const Set * s, const Pose * pose) {
  return union_set_pose(s, pose);
}

EMSCRIPTEN_KEEPALIVE
double distance_set_pose_w(const Set * s, const Pose * pose) {
  return distance_set_pose(s, pose);
}

EMSCRIPTEN_KEEPALIVE
double distance_poseset_poseset_w(const Set * s1, const Set * s2) {
  return distance_poseset_poseset(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_from_mfjson_w(const char * str) {
  return tpose_from_mfjson(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_in_w(const char * str) {
  return tpose_in(str);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tposeinst_make_w(const Pose * pose, long long t) {
  return tposeinst_make(pose, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_from_base_temp_w(const Pose * pose, const Temporal * temp) {
  return tpose_from_base_temp(pose, temp);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tposeseq_from_base_tstzset_w(const Pose * pose, const Set * s) {
  return tposeseq_from_base_tstzset(pose, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tposeseq_from_base_tstzspan_w(const Pose * pose, const Span * s, interpType interp) {
  return tposeseq_from_base_tstzspan(pose, s, interp);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tposeseqset_from_base_tstzspanset_w(const Pose * pose, const SpanSet * ss, interpType interp) {
  return tposeseqset_from_base_tstzspanset(pose, ss, interp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_make_w(const Temporal * tpoint, const Temporal * ttheta) {
  return tpose_make(tpoint, ttheta);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_to_tpoint_w(const Temporal * temp) {
  return tpose_to_tpoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_to_tgeompoint_w(const Temporal * temp) {
  return tpose_to_tgeompoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_to_tgeogpoint_w(const Temporal * temp) {
  return tpose_to_tgeogpoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Pose * tpose_end_value_w(const Temporal * temp) {
  return tpose_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
Set * tpose_points_w(const Temporal * temp) {
  return tpose_points(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_yaw_w(const Temporal * temp) {
  return tpose_yaw(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_pitch_w(const Temporal * temp) {
  return tpose_pitch(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_roll_w(const Temporal * temp) {
  return tpose_roll(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_speed_w(const Temporal * temp) {
  return tpose_speed(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_angular_speed_w(const Temporal * temp) {
  return tpose_angular_speed(temp);
}

EMSCRIPTEN_KEEPALIVE
Pose * tpose_start_value_w(const Temporal * temp) {
  return tpose_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * tpose_trajectory_w(const Temporal * temp) {
  return tpose_trajectory(temp);
}

EMSCRIPTEN_KEEPALIVE
Pose * tpose_value_w(const Temporal * temp) {
  return tpose_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tpose_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, Pose * *_out) {
  Pose * r;
  if (!tpose_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tpose_value_n_w(const Temporal * temp, int n, Pose * *_out) {
  Pose * r;
  if (!tpose_value_n(temp, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Pose ** tpose_values_w(const Temporal * temp, int * count) {
  return tpose_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** tpose_unnest_w(const Temporal * temp, Pose *** values, int * count) {
  return tpose_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_at_elevation_w(const Temporal * temp, const Span * s) {
  return tpose_at_elevation(temp, s);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_at_geom_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tpose_at_geom(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_at_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return tpose_at_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_at_pose_w(const Temporal * temp, const Pose * pose) {
  return tpose_at_pose(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_minus_elevation_w(const Temporal * temp, const Span * s) {
  return tpose_minus_elevation(temp, s);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_minus_geom_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tpose_minus_geom(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_minus_pose_w(const Temporal * temp, const Pose * pose) {
  return tpose_minus_pose(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tpose_minus_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return tpose_minus_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tpose_pose_w(const Temporal * temp, const Pose * pose) {
  return tdistance_tpose_pose(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tpose_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tdistance_tpose_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tpose_tpose_w(const Temporal * temp1, const Temporal * temp2) {
  return tdistance_tpose_tpose(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
double nad_tpose_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return nad_tpose_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
double nad_tpose_pose_w(const Temporal * temp, const Pose * pose) {
  return nad_tpose_pose(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
double nad_tpose_stbox_w(const Temporal * temp, const STBox * bbox) {
  return nad_tpose_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
double nad_tpose_tpose_w(const Temporal * temp1, const Temporal * temp2) {
  return nad_tpose_tpose(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tpose_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return nai_tpose_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tpose_pose_w(const Temporal * temp, const Pose * pose) {
  return nai_tpose_pose(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tpose_tpose_w(const Temporal * temp1, const Temporal * temp2) {
  return nai_tpose_tpose(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tpose_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return shortestline_tpose_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tpose_pose_w(const Temporal * temp, const Pose * pose) {
  return shortestline_tpose_pose(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tpose_tpose_w(const Temporal * temp1, const Temporal * temp2) {
  return shortestline_tpose_tpose(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_pose_tpose_w(const Pose * pose, const Temporal * temp) {
  return always_eq_pose_tpose(pose, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tpose_pose_w(const Temporal * temp, const Pose * pose) {
  return always_eq_tpose_pose(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tpose_tpose_w(const Temporal * temp1, const Temporal * temp2) {
  return always_eq_tpose_tpose(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_pose_tpose_w(const Pose * pose, const Temporal * temp) {
  return always_ne_pose_tpose(pose, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tpose_pose_w(const Temporal * temp, const Pose * pose) {
  return always_ne_tpose_pose(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tpose_tpose_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ne_tpose_tpose(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_stbox_tpose_w(const STBox * bbox, const Temporal * temp) {
  return always_overlaps_stbox_tpose(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tpose_stbox_w(const Temporal * temp, const STBox * bbox) {
  return always_overlaps_tpose_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tpose_tpose_w(const Temporal * temp1, const Temporal * temp2) {
  return always_overlaps_tpose_tpose(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_pose_tpose_w(const Pose * pose, const Temporal * temp) {
  return ever_eq_pose_tpose(pose, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tpose_pose_w(const Temporal * temp, const Pose * pose) {
  return ever_eq_tpose_pose(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tpose_tpose_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_eq_tpose_tpose(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_pose_tpose_w(const Pose * pose, const Temporal * temp) {
  return ever_ne_pose_tpose(pose, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tpose_pose_w(const Temporal * temp, const Pose * pose) {
  return ever_ne_tpose_pose(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tpose_tpose_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ne_tpose_tpose(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_stbox_tpose_w(const STBox * bbox, const Temporal * temp) {
  return ever_overlaps_stbox_tpose(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tpose_stbox_w(const Temporal * temp, const STBox * bbox) {
  return ever_overlaps_tpose_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tpose_tpose_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_overlaps_tpose_tpose(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_pose_tpose_w(const Pose * pose, const Temporal * temp) {
  return teq_pose_tpose(pose, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_tpose_pose_w(const Temporal * temp, const Pose * pose) {
  return teq_tpose_pose(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_pose_tpose_w(const Pose * pose, const Temporal * temp) {
  return tne_pose_tpose(pose, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_tpose_pose_w(const Temporal * temp, const Pose * pose) {
  return tne_tpose_pose(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * posechain_in_w(const char * str) {
  return posechain_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * posechain_out_w(const PoseChain * pc, int maxdd, size_t * size_out) {
  return posechain_out(pc, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * posechain_as_text_w(const PoseChain * pc, int maxdd, size_t * size_out) {
  return posechain_as_text(pc, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char ** posechainarr_as_ewkt_w(const PoseChain ** posechainarr, int count, int maxdd) {
  return posechainarr_as_ewkt(posechainarr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
char ** posechainarr_as_text_w(const PoseChain ** posechainarr, int count, int maxdd) {
  return posechainarr_as_text(posechainarr, count, maxdd);
}

EMSCRIPTEN_KEEPALIVE
uint8 * posechain_as_ewkb_w(const PoseChain * pc, uint8 variant, size_t * size_out) {
  return posechain_as_ewkb(pc, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * posechain_as_ewkt_w(const PoseChain * pc, int maxdd, size_t * size_out) {
  return posechain_as_ewkt(pc, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * posechain_as_wkb_w(const PoseChain * pc, uint8 variant, size_t * size_out) {
  return posechain_as_wkb(pc, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * posechain_as_hexewkb_w(const PoseChain * pc, uint8 variant, size_t * size_out) {
  return posechain_as_hexewkb(pc, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * posechain_as_hexwkb_w(const PoseChain * pc, uint8 variant, size_t * size_out) {
  return posechain_as_hexwkb(pc, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * posechain_from_wkb_w(const uint8 * wkb, size_t size) {
  return posechain_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * posechain_from_hexwkb_w(const char * hexwkb) {
  return posechain_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * posechain_make_w(const Pose ** poses, int count) {
  return posechain_make(poses, count);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * posechain_copy_w(const PoseChain * pc) {
  return posechain_copy(pc);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * posechain_append_w(const PoseChain * pc, const Pose * pose) {
  return posechain_append(pc, pose);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * pose_to_posechain_w(const Pose * pose) {
  return pose_to_posechain(pose);
}

EMSCRIPTEN_KEEPALIVE
Pose * posechain_to_pose_w(const PoseChain * pc) {
  return posechain_to_pose(pc);
}

EMSCRIPTEN_KEEPALIVE
Pose * posechain_prefix_pose_w(const PoseChain * pc, int n) {
  return posechain_prefix_pose(pc, n);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * posechain_to_point_w(const PoseChain * pc) {
  return posechain_to_point(pc);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * posechain_to_geog_w(const PoseChain * pc) {
  return posechain_to_geog(pc);
}

EMSCRIPTEN_KEEPALIVE
STBox * posechain_to_stbox_w(const PoseChain * pc) {
  return posechain_to_stbox(pc);
}

EMSCRIPTEN_KEEPALIVE
STBox * posechain_timestamptz_to_stbox_w(const PoseChain * pc, long long t) {
  return posechain_timestamptz_to_stbox(pc, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
STBox * posechain_tstzspan_to_stbox_w(const PoseChain * pc, const Span * s) {
  return posechain_tstzspan_to_stbox(pc, s);
}

EMSCRIPTEN_KEEPALIVE
int posechain_num_poses_w(const PoseChain * pc) {
  return posechain_num_poses(pc);
}

EMSCRIPTEN_KEEPALIVE
Pose * posechain_start_pose_w(const PoseChain * pc) {
  return posechain_start_pose(pc);
}

EMSCRIPTEN_KEEPALIVE
Pose * posechain_end_pose_w(const PoseChain * pc) {
  return posechain_end_pose(pc);
}

EMSCRIPTEN_KEEPALIVE
Pose * posechain_pose_n_w(const PoseChain * pc, int n) {
  return posechain_pose_n(pc, n);
}

EMSCRIPTEN_KEEPALIVE
Pose ** posechain_poses_w(const PoseChain * pc, int * count) {
  return posechain_poses(pc, count);
}

EMSCRIPTEN_KEEPALIVE
uint32 posechain_hash_w(const PoseChain * pc) {
  return posechain_hash(pc);
}

EMSCRIPTEN_KEEPALIVE
uint64 posechain_hash_extended_w(const PoseChain * pc, uint64 seed) {
  return posechain_hash_extended(pc, seed);
}

EMSCRIPTEN_KEEPALIVE
int posechain_mem_size_w(const PoseChain * pc) {
  return posechain_mem_size(pc);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * posechain_round_w(const PoseChain * pc, int maxdd) {
  return posechain_round(pc, maxdd);
}

EMSCRIPTEN_KEEPALIVE
int32 posechain_srid_w(const PoseChain * pc) {
  return posechain_srid(pc);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * posechain_set_srid_w(const PoseChain * pc, int32 srid) {
  return posechain_set_srid(pc, srid);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * posechain_transform_w(const PoseChain * pc, int32 srid_to) {
  return posechain_transform(pc, srid_to);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * posechain_transform_pipeline_w(const PoseChain * pc, const char * pipelinestr, int32 srid, int is_forward) {
  return posechain_transform_pipeline(pc, pipelinestr, srid, (bool) is_forward);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_from_geopose_w(const char * json) {
  return tposechain_from_geopose(json);
}

EMSCRIPTEN_KEEPALIVE
char * tposechain_as_geopose_w(const Temporal * temp, int maxdd, size_t * size_out) {
  return tposechain_as_geopose(temp, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * tposechainarr_as_geopose_w(const Temporal ** temparr, int count, int maxdd, size_t * size_out) {
  return tposechainarr_as_geopose(temparr, count, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
int posechain_eq_w(const PoseChain * pc1, const PoseChain * pc2) {
  return (int) posechain_eq(pc1, pc2);
}

EMSCRIPTEN_KEEPALIVE
int posechain_ne_w(const PoseChain * pc1, const PoseChain * pc2) {
  return (int) posechain_ne(pc1, pc2);
}

EMSCRIPTEN_KEEPALIVE
int posechain_cmp_w(const PoseChain * pc1, const PoseChain * pc2) {
  return posechain_cmp(pc1, pc2);
}

EMSCRIPTEN_KEEPALIVE
int posechain_lt_w(const PoseChain * pc1, const PoseChain * pc2) {
  return (int) posechain_lt(pc1, pc2);
}

EMSCRIPTEN_KEEPALIVE
int posechain_le_w(const PoseChain * pc1, const PoseChain * pc2) {
  return (int) posechain_le(pc1, pc2);
}

EMSCRIPTEN_KEEPALIVE
int posechain_gt_w(const PoseChain * pc1, const PoseChain * pc2) {
  return (int) posechain_gt(pc1, pc2);
}

EMSCRIPTEN_KEEPALIVE
int posechain_ge_w(const PoseChain * pc1, const PoseChain * pc2) {
  return (int) posechain_ge(pc1, pc2);
}

EMSCRIPTEN_KEEPALIVE
double distance_posechain_geo_w(const PoseChain * pc, const GSERIALIZED * gs) {
  return distance_posechain_geo(pc, gs);
}

EMSCRIPTEN_KEEPALIVE
double distance_posechain_posechain_w(const PoseChain * pc1, const PoseChain * pc2) {
  return distance_posechain_posechain(pc1, pc2);
}

EMSCRIPTEN_KEEPALIVE
double distance_posechain_stbox_w(const PoseChain * pc, const STBox * bbox) {
  return distance_posechain_stbox(pc, bbox);
}

EMSCRIPTEN_KEEPALIVE
Set * posechainset_in_w(const char * str) {
  return posechainset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * posechainset_make_w(const PoseChain ** values, int count) {
  return posechainset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
Set * posechain_to_set_w(const PoseChain * pc) {
  return posechain_to_set(pc);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * posechainset_end_value_w(const Set * s) {
  return posechainset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * posechainset_start_value_w(const Set * s) {
  return posechainset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int posechainset_value_n_w(const Set * s, int n, PoseChain * *_out) {
  PoseChain * r;
  if (!posechainset_value_n(s, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
PoseChain ** posechainset_values_w(const Set * s, int * count) {
  return posechainset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
int contained_posechain_set_w(const PoseChain * pc, const Set * s) {
  return (int) contained_posechain_set(pc, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_posechain_w(const Set * s, PoseChain * pc) {
  return (int) contains_set_posechain(s, pc);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_posechain_set_w(const PoseChain * pc, const Set * s) {
  return intersection_posechain_set(pc, s);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_posechain_w(const Set * s, const PoseChain * pc) {
  return intersection_set_posechain(s, pc);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_posechain_set_w(const PoseChain * pc, const Set * s) {
  return minus_posechain_set(pc, s);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_posechain_w(const Set * s, const PoseChain * pc) {
  return minus_set_posechain(s, pc);
}

EMSCRIPTEN_KEEPALIVE
Set * posechain_union_transfn_w(Set * state, const PoseChain * pc) {
  return posechain_union_transfn(state, pc);
}

EMSCRIPTEN_KEEPALIVE
Set * union_posechain_set_w(const PoseChain * pc, const Set * s) {
  return union_posechain_set(pc, s);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_posechain_w(const Set * s, const PoseChain * pc) {
  return union_set_posechain(s, pc);
}

EMSCRIPTEN_KEEPALIVE
double distance_set_posechain_w(const Set * s, const PoseChain * pc) {
  return distance_set_posechain(s, pc);
}

EMSCRIPTEN_KEEPALIVE
double distance_posechainset_posechainset_w(const Set * s1, const Set * s2) {
  return distance_posechainset_posechainset(s1, s2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_in_w(const char * str) {
  return tposechain_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_from_mfjson_w(const char * mfjson) {
  return tposechain_from_mfjson(mfjson);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tposechaininst_make_w(const PoseChain * pc, long long t) {
  return tposechaininst_make(pc, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_from_base_temp_w(const PoseChain * pc, const Temporal * temp) {
  return tposechain_from_base_temp(pc, temp);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tposechainseq_from_base_tstzset_w(const PoseChain * pc, const Set * s) {
  return tposechainseq_from_base_tstzset(pc, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tposechainseq_from_base_tstzspan_w(const PoseChain * pc, const Span * s, interpType interp) {
  return tposechainseq_from_base_tstzspan(pc, s, interp);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tposechainseqset_from_base_tstzspanset_w(const PoseChain * pc, const SpanSet * ss, interpType interp) {
  return tposechainseqset_from_base_tstzspanset(pc, ss, interp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_to_tpose_w(const Temporal * temp) {
  return tposechain_to_tpose(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_to_tgeompoint_w(const Temporal * temp) {
  return tposechain_to_tgeompoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_to_tgeogpoint_w(const Temporal * temp) {
  return tposechain_to_tgeogpoint(temp);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * tposechain_end_value_w(const Temporal * temp) {
  return tposechain_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tposechain_num_poses_w(const Temporal * temp) {
  return tposechain_num_poses(temp);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * tposechain_start_value_w(const Temporal * temp) {
  return tposechain_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
PoseChain * tposechain_value_w(const Temporal * temp) {
  return tposechain_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tposechain_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, PoseChain * *_out) {
  PoseChain * r;
  if (!tposechain_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int tposechain_value_n_w(const Temporal * temp, int n, PoseChain * *_out) {
  PoseChain * r;
  if (!tposechain_value_n(temp, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
PoseChain ** tposechain_values_w(const Temporal * temp, int * count) {
  return tposechain_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** tposechain_unnest_w(const Temporal * temp, PoseChain *** values, int * count) {
  return tposechain_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_rotate_w(const Temporal * temp, double angle, double x0, double y0) {
  return tposechain_rotate(temp, angle, x0, y0);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_rotate_x_w(const Temporal * temp, double angle) {
  return tposechain_rotate_x(temp, angle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_rotate_y_w(const Temporal * temp, double angle) {
  return tposechain_rotate_y(temp, angle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_rotate_z_w(const Temporal * temp, double angle) {
  return tposechain_rotate_z(temp, angle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_translate_w(const Temporal * temp, double deltax, double deltay, double deltaz) {
  return tposechain_translate(temp, deltax, deltay, deltaz);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_at_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return tposechain_at_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_at_value_w(const Temporal * temp, const PoseChain * pc) {
  return tposechain_at_value(temp, pc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_minus_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return tposechain_minus_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tposechain_minus_value_w(const Temporal * temp, const PoseChain * pc) {
  return tposechain_minus_value(temp, pc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tposechain_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tdistance_tposechain_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tposechain_posechain_w(const Temporal * temp, const PoseChain * pc) {
  return tdistance_tposechain_posechain(temp, pc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_tposechain_tposechain_w(const Temporal * temp1, const Temporal * temp2) {
  return tdistance_tposechain_tposechain(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
double nad_tposechain_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return nad_tposechain_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
double nad_tposechain_posechain_w(const Temporal * temp, const PoseChain * pc) {
  return nad_tposechain_posechain(temp, pc);
}

EMSCRIPTEN_KEEPALIVE
double nad_tposechain_stbox_w(const Temporal * temp, const STBox * bbox) {
  return nad_tposechain_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
double nad_tposechain_tposechain_w(const Temporal * temp1, const Temporal * temp2) {
  return nad_tposechain_tposechain(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tposechain_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return nai_tposechain_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tposechain_posechain_w(const Temporal * temp, const PoseChain * pc) {
  return nai_tposechain_posechain(temp, pc);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_tposechain_tposechain_w(const Temporal * temp1, const Temporal * temp2) {
  return nai_tposechain_tposechain(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tposechain_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return shortestline_tposechain_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tposechain_posechain_w(const Temporal * temp, const PoseChain * pc) {
  return shortestline_tposechain_posechain(temp, pc);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_tposechain_tposechain_w(const Temporal * temp1, const Temporal * temp2) {
  return shortestline_tposechain_tposechain(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_posechain_tposechain_w(const PoseChain * posechain, const Temporal * temp) {
  return always_eq_posechain_tposechain(posechain, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tposechain_posechain_w(const Temporal * temp, const PoseChain * posechain) {
  return always_eq_tposechain_posechain(temp, posechain);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tposechain_tposechain_w(const Temporal * temp1, const Temporal * temp2) {
  return always_eq_tposechain_tposechain(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_posechain_tposechain_w(const PoseChain * posechain, const Temporal * temp) {
  return always_ne_posechain_tposechain(posechain, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tposechain_posechain_w(const Temporal * temp, const PoseChain * posechain) {
  return always_ne_tposechain_posechain(temp, posechain);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tposechain_tposechain_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ne_tposechain_tposechain(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_stbox_tposechain_w(const STBox * bbox, const Temporal * temp) {
  return always_overlaps_stbox_tposechain(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_tposechain_stbox_w(const Temporal * temp, const STBox * bbox) {
  return always_overlaps_tposechain_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_posechain_tposechain_w(const PoseChain * posechain, const Temporal * temp) {
  return ever_eq_posechain_tposechain(posechain, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tposechain_posechain_w(const Temporal * temp, const PoseChain * posechain) {
  return ever_eq_tposechain_posechain(temp, posechain);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tposechain_tposechain_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_eq_tposechain_tposechain(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_posechain_tposechain_w(const PoseChain * posechain, const Temporal * temp) {
  return ever_ne_posechain_tposechain(posechain, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tposechain_posechain_w(const Temporal * temp, const PoseChain * posechain) {
  return ever_ne_tposechain_posechain(temp, posechain);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tposechain_tposechain_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ne_tposechain_tposechain(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_stbox_tposechain_w(const STBox * bbox, const Temporal * temp) {
  return ever_overlaps_stbox_tposechain(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_tposechain_stbox_w(const Temporal * temp, const STBox * bbox) {
  return ever_overlaps_tposechain_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_posechain_tposechain_w(const PoseChain * posechain, const Temporal * temp) {
  return teq_posechain_tposechain(posechain, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_tposechain_posechain_w(const Temporal * temp, const PoseChain * posechain) {
  return teq_tposechain_posechain(temp, posechain);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_posechain_tposechain_w(const PoseChain * posechain, const Temporal * temp) {
  return tne_posechain_tposechain(posechain, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_tposechain_posechain_w(const Temporal * temp, const PoseChain * posechain) {
  return tne_tposechain_posechain(temp, posechain);
}


/* === meos_quadbin.h === */

EMSCRIPTEN_KEEPALIVE
char * quadbin_as_hexwkb_w(uint64_t cell, uint8 variant, size_t * size_out) {
  return quadbin_as_hexwkb(cell, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * quadbin_as_wkb_w(uint64_t cell, uint8 variant, size_t * size_out) {
  return quadbin_as_wkb(cell, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint64_t quadbin_from_hexwkb_w(const char * hexwkb) {
  return quadbin_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
uint64_t quadbin_from_wkb_w(const uint8 * wkb, size_t size) {
  return quadbin_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
uint64_t quadbin_in_w(const char * str) {
  return quadbin_in(str);
}

EMSCRIPTEN_KEEPALIVE
uint64_t bigint_to_quadbin_w(int64 i) {
  return bigint_to_quadbin(i);
}

EMSCRIPTEN_KEEPALIVE
char * quadbin_out_w(uint64_t cell, size_t * size_out) {
  return quadbin_out(cell, size_out);
}

EMSCRIPTEN_KEEPALIVE
int quadbin_eq_w(uint64_t a, uint64_t b) {
  return (int) quadbin_eq(a, b);
}

EMSCRIPTEN_KEEPALIVE
int quadbin_ne_w(uint64_t a, uint64_t b) {
  return (int) quadbin_ne(a, b);
}

EMSCRIPTEN_KEEPALIVE
int quadbin_lt_w(uint64_t a, uint64_t b) {
  return (int) quadbin_lt(a, b);
}

EMSCRIPTEN_KEEPALIVE
int quadbin_le_w(uint64_t a, uint64_t b) {
  return (int) quadbin_le(a, b);
}

EMSCRIPTEN_KEEPALIVE
int quadbin_gt_w(uint64_t a, uint64_t b) {
  return (int) quadbin_gt(a, b);
}

EMSCRIPTEN_KEEPALIVE
int quadbin_ge_w(uint64_t a, uint64_t b) {
  return (int) quadbin_ge(a, b);
}

EMSCRIPTEN_KEEPALIVE
int quadbin_cmp_w(uint64_t a, uint64_t b) {
  return quadbin_cmp(a, b);
}

EMSCRIPTEN_KEEPALIVE
uint32 quadbin_hash_w(uint64_t cell) {
  return quadbin_hash(cell);
}

EMSCRIPTEN_KEEPALIVE
uint64 quadbin_hash_extended_w(uint64_t cell, uint64 seed) {
  return quadbin_hash_extended(cell, seed);
}

EMSCRIPTEN_KEEPALIVE
int quadbin_is_valid_index_w(uint64_t index) {
  return (int) quadbin_is_valid_index(index);
}

EMSCRIPTEN_KEEPALIVE
int quadbin_is_valid_cell_w(uint64_t cell) {
  return (int) quadbin_is_valid_cell(cell);
}

EMSCRIPTEN_KEEPALIVE
uint64_t quadbin_tile_to_cell_w(uint32 x, uint32 y, uint32 z) {
  return quadbin_tile_to_cell(x, y, z);
}

EMSCRIPTEN_KEEPALIVE
int * quadbin_cell_to_tile_w(uint64_t cell, int * count) {
  return quadbin_cell_to_tile(cell, count);
}

EMSCRIPTEN_KEEPALIVE
uint32 quadbin_get_resolution_w(uint64_t cell) {
  return quadbin_get_resolution(cell);
}

EMSCRIPTEN_KEEPALIVE
uint64_t quadbin_cell_to_parent_w(uint64_t cell, uint32 resolution) {
  return quadbin_cell_to_parent(cell, resolution);
}

EMSCRIPTEN_KEEPALIVE
uint64_t * quadbin_cell_to_children_w(uint64_t cell, uint32 resolution, int * count) {
  return quadbin_cell_to_children(cell, resolution, count);
}

EMSCRIPTEN_KEEPALIVE
uint64_t quadbin_cell_sibling_w(uint64_t cell, const char * direction) {
  return quadbin_cell_sibling(cell, direction);
}

EMSCRIPTEN_KEEPALIVE
uint64_t * quadbin_k_ring_w(uint64_t cell, int k, int * count) {
  return quadbin_k_ring(cell, k, count);
}

EMSCRIPTEN_KEEPALIVE
uint64_t quadbin_point_to_cell_w(double longitude, double latitude, uint32 resolution) {
  return quadbin_point_to_cell(longitude, latitude, resolution);
}

EMSCRIPTEN_KEEPALIVE
uint64_t geo_to_quadbin_cell_w(const GSERIALIZED * point, int32 resolution) {
  return geo_to_quadbin_cell(point, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * geo_to_quadbin_set_w(const GSERIALIZED * gs, int32 resolution) {
  return geo_to_quadbin_set(gs, resolution);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * quadbin_cell_to_geompoint_w(uint64_t cell) {
  return quadbin_cell_to_geompoint(cell);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * quadbin_cell_to_geom_w(uint64_t cell) {
  return quadbin_cell_to_geom(cell);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_quadbinset_tquadbin_w(const Set * cells, const Temporal * tqb) {
  return ever_eq_quadbinset_tquadbin(cells, tqb);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_quadbinset_tquadbin_w(const Set * cells, const Temporal * tqb) {
  return always_eq_quadbinset_tquadbin(cells, tqb);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tquadbin_quadbinset_w(const Temporal * tqb, const Set * cells) {
  return ever_eq_tquadbin_quadbinset(tqb, cells);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tquadbin_quadbinset_w(const Temporal * tqb, const Set * cells) {
  return always_eq_tquadbin_quadbinset(tqb, cells);
}

EMSCRIPTEN_KEEPALIVE
STBox * quadbin_to_stbox_w(uint64_t cell) {
  return quadbin_to_stbox(cell);
}

EMSCRIPTEN_KEEPALIVE
STBox * quadbin_timestamptz_to_stbox_w(uint64_t cell, long long t) {
  return quadbin_timestamptz_to_stbox(cell, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
STBox * quadbin_tstzspan_to_stbox_w(uint64_t cell, const Span * s) {
  return quadbin_tstzspan_to_stbox(cell, s);
}

EMSCRIPTEN_KEEPALIVE
double quadbin_cell_area_w(uint64_t cell) {
  return quadbin_cell_area(cell);
}

EMSCRIPTEN_KEEPALIVE
char * quadbin_index_to_string_w(uint64_t index, size_t * size_out) {
  return quadbin_index_to_string(index, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint64_t quadbin_string_to_index_w(const char * str) {
  return quadbin_string_to_index(str);
}

EMSCRIPTEN_KEEPALIVE
char * quadbin_cell_to_quadkey_w(uint64_t cell, size_t * size_out) {
  return quadbin_cell_to_quadkey(cell, size_out);
}

EMSCRIPTEN_KEEPALIVE
Set * quadbin_grid_disk_w(uint64_t origin, int k) {
  return quadbin_grid_disk(origin, k);
}

EMSCRIPTEN_KEEPALIVE
Set * quadbinset_grid_disk_w(const Set * cells, int k) {
  return quadbinset_grid_disk(cells, k);
}

EMSCRIPTEN_KEEPALIVE
Set * quadbin_cell_to_children_set_w(uint64_t origin, int resolution) {
  return quadbin_cell_to_children_set(origin, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * quadbinset_compact_cells_w(const Set * cells) {
  return quadbinset_compact_cells(cells);
}

EMSCRIPTEN_KEEPALIVE
Set * quadbinset_uncompact_cells_w(const Set * cells, int resolution) {
  return quadbinset_uncompact_cells(cells, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * quadbin_cell_to_cover_w(uint64_t cell, int resolution) {
  return quadbin_cell_to_cover(cell, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * quadbinset_cover_cells_w(const Set * cells, int resolution) {
  return quadbinset_cover_cells(cells, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * quadbinset_in_w(const char * str) {
  return quadbinset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * quadbinset_make_w(const uint64_t * values, int count) {
  return quadbinset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
uint64_t quadbinset_end_value_w(const Set * s) {
  return quadbinset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
uint64_t quadbinset_start_value_w(const Set * s) {
  return quadbinset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int quadbinset_value_n_w(const Set * s, int n, unsigned long long *_out) {
  uint64_t r;
  if (!quadbinset_value_n(s, n, &r)) return 0;
  *_out = (unsigned long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
uint64_t * quadbinset_values_w(const Set * s, int * count) {
  return quadbinset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
int contained_quadbin_set_w(uint64_t cell, const Set * s) {
  return (int) contained_quadbin_set(cell, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_quadbin_w(const Set * s, uint64_t cell) {
  return (int) contains_set_quadbin(s, cell);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_quadbin_set_w(uint64_t cell, const Set * s) {
  return intersection_quadbin_set(cell, s);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_quadbin_w(const Set * s, uint64_t cell) {
  return intersection_set_quadbin(s, cell);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_quadbin_set_w(uint64_t cell, const Set * s) {
  return minus_quadbin_set(cell, s);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_quadbin_w(const Set * s, uint64_t cell) {
  return minus_set_quadbin(s, cell);
}

EMSCRIPTEN_KEEPALIVE
Set * union_quadbin_set_w(uint64_t cell, const Set * s) {
  return union_quadbin_set(cell, s);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_quadbin_w(const Set * s, uint64_t cell) {
  return union_set_quadbin(s, cell);
}

EMSCRIPTEN_KEEPALIVE
Set * quadbin_union_transfn_w(Set * state, uint64_t cell) {
  return quadbin_union_transfn(state, cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tquadbin_in_w(const char * str) {
  return tquadbin_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tquadbin_from_mfjson_w(const char * mfjson) {
  return tquadbin_from_mfjson(mfjson);
}

EMSCRIPTEN_KEEPALIVE
TInstant * tquadbininst_make_w(uint64_t value, long long t) {
  return tquadbininst_make(value, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tquadbin_from_base_temp_w(uint64_t value, const Temporal * temp) {
  return tquadbin_from_base_temp(value, temp);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tquadbinseq_from_base_tstzset_w(uint64_t value, const Set * s) {
  return tquadbinseq_from_base_tstzset(value, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tquadbinseq_from_base_tstzspan_w(uint64_t value, const Span * s) {
  return tquadbinseq_from_base_tstzspan(value, s);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tquadbinseqset_from_base_tstzspanset_w(uint64_t value, const SpanSet * ss) {
  return tquadbinseqset_from_base_tstzspanset(value, ss);
}

EMSCRIPTEN_KEEPALIVE
TSequence * tquadbinseq_make_w(const uint64_t * values, const TimestampTz * times, int count, int lower_inc, int upper_inc) {
  return tquadbinseq_make(values, times, count, (bool) lower_inc, (bool) upper_inc);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * tquadbinseqset_make_w(const TSequence ** sequences, int count) {
  return tquadbinseqset_make(sequences, count);
}

EMSCRIPTEN_KEEPALIVE
uint64_t tquadbin_start_value_w(const Temporal * temp) {
  return tquadbin_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
uint64_t tquadbin_end_value_w(const Temporal * temp) {
  return tquadbin_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
uint64_t tquadbin_value_w(const Temporal * temp) {
  return tquadbin_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int tquadbin_value_n_w(const Temporal * temp, int n, unsigned long long *_out) {
  uint64_t r;
  if (!tquadbin_value_n(temp, n, &r)) return 0;
  *_out = (unsigned long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
uint64_t * tquadbin_values_w(const Temporal * temp, int * count) {
  return tquadbin_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** tquadbin_unnest_w(const Temporal * temp, uint64_t ** values, int * count) {
  return tquadbin_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
int tquadbin_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, unsigned long long *_out) {
  uint64_t r;
  if (!tquadbin_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = (unsigned long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Set * quadbin_to_set_w(uint64_t cell) {
  return quadbin_to_set(cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbigint_to_tquadbin_w(const Temporal * temp) {
  return tbigint_to_tquadbin(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tquadbin_to_tbigint_w(const Temporal * temp) {
  return tquadbin_to_tbigint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tquadbin_to_tgeogpoint_w(const Temporal * temp) {
  return tquadbin_to_tgeogpoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tquadbin_to_tgeography_w(const Temporal * temp) {
  return tquadbin_to_tgeography(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tquadbin_at_value_w(const Temporal * temp, uint64_t cell) {
  return tquadbin_at_value(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tquadbin_minus_value_w(const Temporal * temp, uint64_t cell) {
  return tquadbin_minus_value(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_quadbin_tquadbin_w(uint64_t cell, const Temporal * temp) {
  return ever_eq_quadbin_tquadbin(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tquadbin_quadbin_w(const Temporal * temp, uint64_t cell) {
  return ever_eq_tquadbin_quadbin(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_quadbin_tquadbin_w(uint64_t cell, const Temporal * temp) {
  return ever_ne_quadbin_tquadbin(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tquadbin_quadbin_w(const Temporal * temp, uint64_t cell) {
  return ever_ne_tquadbin_quadbin(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_quadbin_tquadbin_w(uint64_t cell, const Temporal * temp) {
  return always_eq_quadbin_tquadbin(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tquadbin_quadbin_w(const Temporal * temp, uint64_t cell) {
  return always_eq_tquadbin_quadbin(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_quadbin_tquadbin_w(uint64_t cell, const Temporal * temp) {
  return always_ne_quadbin_tquadbin(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tquadbin_quadbin_w(const Temporal * temp, uint64_t cell) {
  return always_ne_tquadbin_quadbin(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_tquadbin_tquadbin_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_eq_tquadbin_tquadbin(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_tquadbin_tquadbin_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ne_tquadbin_tquadbin(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_tquadbin_tquadbin_w(const Temporal * temp1, const Temporal * temp2) {
  return always_eq_tquadbin_tquadbin(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_tquadbin_tquadbin_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ne_tquadbin_tquadbin(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_quadbin_tquadbin_w(uint64_t cell, const Temporal * temp) {
  return teq_quadbin_tquadbin(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_tquadbin_quadbin_w(const Temporal * temp, uint64_t cell) {
  return teq_tquadbin_quadbin(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_quadbin_tquadbin_w(uint64_t cell, const Temporal * temp) {
  return tne_quadbin_tquadbin(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_tquadbin_quadbin_w(const Temporal * temp, uint64_t cell) {
  return tne_tquadbin_quadbin(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeogpoint_to_tquadbin_w(const Temporal * temp, int32 resolution, int border_inc) {
  return tgeogpoint_to_tquadbin(temp, resolution, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeompoint_to_tquadbin_w(const Temporal * temp, int32 resolution, int border_inc) {
  return tgeompoint_to_tquadbin(temp, resolution, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tgeogpoint_quadbin_split_w(const Temporal * temp, int32 resolution, int border_inc, uint64_t ** cells, int * count) {
  return tgeogpoint_quadbin_split(temp, resolution, (bool) border_inc, cells, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tgeompoint_quadbin_split_w(const Temporal * temp, int32 resolution, int border_inc, uint64_t ** cells, int * count) {
  return tgeompoint_quadbin_split(temp, resolution, (bool) border_inc, cells, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tquadbin_cell_to_quadkey_w(const Temporal * temp) {
  return tquadbin_cell_to_quadkey(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tquadbin_grid_distance_w(const Temporal * origin, const Temporal * dest) {
  return tquadbin_grid_distance(origin, dest);
}


/* === meos_raster.h === */

EMSCRIPTEN_KEEPALIVE
size_t raquet_pixtype_size_w(MeosPixType pixtype) {
  return raquet_pixtype_size(pixtype);
}

EMSCRIPTEN_KEEPALIVE
const char * meospixtype_name_w(MeosPixType pixtype) {
  return meospixtype_name(pixtype);
}

EMSCRIPTEN_KEEPALIVE
MeosPixType meospixtype_from_string_w(const char * str) {
  return meospixtype_from_string(str);
}

EMSCRIPTEN_KEEPALIVE
Raquet * raquet_in_w(const char * str) {
  return raquet_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * raquet_out_w(const Raquet * rq, size_t * size_out) {
  return raquet_out(rq, size_out);
}

EMSCRIPTEN_KEEPALIVE
Raquet * raquet_from_wkb_w(const uint8 * wkb, size_t size) {
  return raquet_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
Raquet * raquet_from_hexwkb_w(const char * hexwkb) {
  return raquet_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
uint8 * raquet_as_wkb_w(const Raquet * rq, uint8 variant, size_t * size_out) {
  return raquet_as_wkb(rq, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * raquet_as_hexwkb_w(const Raquet * rq, uint8 variant, size_t * size_out) {
  return raquet_as_hexwkb(rq, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * raquet_as_coveragejson_w(const Raquet * rq, size_t * size_out) {
  return raquet_as_coveragejson(rq, size_out);
}

EMSCRIPTEN_KEEPALIVE
Raquet * raquet_make_w(uint64_t quadbin, int32 width, int32 height, MeosPixType pixtype, double nodata, int has_nodata, const uint8 * pixels, size_t pixels_size) {
  return raquet_make(quadbin, width, height, pixtype, nodata, (bool) has_nodata, pixels, pixels_size);
}

EMSCRIPTEN_KEEPALIVE
Raquet * raquet_copy_w(const Raquet * rq) {
  return raquet_copy(rq);
}

EMSCRIPTEN_KEEPALIVE
Raquet * raquet_read_w(const char * path, uint64_t quadbin) {
  return raquet_read(path, quadbin);
}

EMSCRIPTEN_KEEPALIVE
Raquet * raquet_read_bytes_w(const uint8 * data, size_t size, uint64_t quadbin) {
  return raquet_read_bytes(data, size, quadbin);
}

EMSCRIPTEN_KEEPALIVE
Raquet * raquet_from_row_w(uint64_t block, const uint8 * data, size_t size, const char * metadata, int band) {
  return raquet_from_row(block, data, size, metadata, band);
}

EMSCRIPTEN_KEEPALIVE
uint64_t raquet_quadbin_w(const Raquet * rq) {
  return raquet_quadbin(rq);
}

EMSCRIPTEN_KEEPALIVE
int raquet_width_w(const Raquet * rq) {
  return raquet_width(rq);
}

EMSCRIPTEN_KEEPALIVE
int raquet_height_w(const Raquet * rq) {
  return raquet_height(rq);
}

EMSCRIPTEN_KEEPALIVE
char * raquet_band_pixel_type_w(const Raquet * rq, size_t * size_out) {
  return raquet_band_pixel_type(rq, size_out);
}

EMSCRIPTEN_KEEPALIVE
int raquet_band_has_nodata_value_w(const Raquet * rq) {
  return (int) raquet_band_has_nodata_value(rq);
}

EMSCRIPTEN_KEEPALIVE
int raquet_band_nodata_value_w(const Raquet * rq, double *_out) {
  double r;
  if (!raquet_band_nodata_value(rq, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
uint8 * raquet_pixels_w(const Raquet * rq, size_t * size_out) {
  return raquet_pixels(rq, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint32 raquet_hash_w(const Raquet * rq) {
  return raquet_hash(rq);
}

EMSCRIPTEN_KEEPALIVE
uint64 raquet_hash_extended_w(const Raquet * rq, uint64 seed) {
  return raquet_hash_extended(rq, seed);
}

EMSCRIPTEN_KEEPALIVE
int raquet_mem_size_w(const Raquet * rq) {
  return raquet_mem_size(rq);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_from_wkb_w(const uint8 * wkb, size_t size) {
  return raster_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
char * raster_as_coveragejson_w(const Raster * rast, size_t * size_out) {
  return raster_as_coveragejson(rast, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * raster_as_gdal_w(const Raster * rast, const char * format, text ** options, int count, int32 srid, size_t * size_out) {
  return raster_as_gdal(rast, format, options, count, srid, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * raster_as_tiff_w(const Raster * rast, text ** options, int count, int32 srid, size_t * size_out) {
  return raster_as_tiff(rast, options, count, srid, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * raster_as_png_w(const Raster * rast, text ** options, int count, size_t * size_out) {
  return raster_as_png(rast, options, count, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * raster_as_jpeg_w(const Raster * rast, text ** options, int count, size_t * size_out) {
  return raster_as_jpeg(rast, options, count, size_out);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_from_gdal_w(const uint8 * data, size_t size, int32 srid) {
  return raster_from_gdal(data, size, srid);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_from_hexwkb_w(const char * hexwkb) {
  return raster_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
uint8 * raster_as_wkb_w(const Raster * rast, uint8 variant, size_t * size_out) {
  return raster_as_wkb(rast, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * raster_as_hexwkb_w(const Raster * rast, uint8 variant, size_t * size_out) {
  return raster_as_hexwkb(rast, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_copy_w(const Raster * rast) {
  return raster_copy(rast);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_make_w(int width, int height, double upperleftx, double upperlefty, double scalex, double scaley, double skewx, double skewy, int32 srid, const char * pixeltype, double nodataval, int has_nodata, const uint8 * pixels, size_t size) {
  return raster_make(width, height, upperleftx, upperlefty, scalex, scaley, skewx, skewy, srid, pixeltype, nodataval, (bool) has_nodata, pixels, size);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_make_empty_w(int width, int height, double upperleftx, double upperlefty, double scalex, double scaley, double skewx, double skewy, int32 srid) {
  return raster_make_empty(width, height, upperleftx, upperlefty, scalex, scaley, skewx, skewy, srid);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_add_band_w(const Raster * rast, int index, const char * pixeltype, double initialvalue, double nodataval, int has_nodata) {
  return raster_add_band(rast, index, pixeltype, initialvalue, nodataval, (bool) has_nodata);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_add_band_raster_w(const Raster * torast, const Raster * fromrast, int fromband, int toindex) {
  return raster_add_band_raster(torast, fromrast, fromband, toindex);
}

EMSCRIPTEN_KEEPALIVE
int raster_mem_size_w(const Raster * rast) {
  return raster_mem_size(rast);
}

EMSCRIPTEN_KEEPALIVE
int raster_num_bands_w(const Raster * rast) {
  return raster_num_bands(rast);
}

EMSCRIPTEN_KEEPALIVE
int raster_width_w(const Raster * rast) {
  return raster_width(rast);
}

EMSCRIPTEN_KEEPALIVE
int raster_height_w(const Raster * rast) {
  return raster_height(rast);
}

EMSCRIPTEN_KEEPALIVE
int32 raster_srid_w(const Raster * rast) {
  return raster_srid(rast);
}

EMSCRIPTEN_KEEPALIVE
double raster_upper_left_x_w(const Raster * rast) {
  return raster_upper_left_x(rast);
}

EMSCRIPTEN_KEEPALIVE
double raster_upper_left_y_w(const Raster * rast) {
  return raster_upper_left_y(rast);
}

EMSCRIPTEN_KEEPALIVE
double raster_scale_x_w(const Raster * rast) {
  return raster_scale_x(rast);
}

EMSCRIPTEN_KEEPALIVE
double raster_scale_y_w(const Raster * rast) {
  return raster_scale_y(rast);
}

EMSCRIPTEN_KEEPALIVE
double raster_skew_x_w(const Raster * rast) {
  return raster_skew_x(rast);
}

EMSCRIPTEN_KEEPALIVE
double raster_skew_y_w(const Raster * rast) {
  return raster_skew_y(rast);
}

EMSCRIPTEN_KEEPALIVE
char * raster_band_pixel_type_w(const Raster * rast, int band, size_t * size_out) {
  return raster_band_pixel_type(rast, band, size_out);
}

EMSCRIPTEN_KEEPALIVE
int raster_band_has_nodata_value_w(const Raster * rast, int band) {
  return (int) raster_band_has_nodata_value(rast, band);
}

EMSCRIPTEN_KEEPALIVE
int raster_band_nodata_value_w(const Raster * rast, int band, double *_out) {
  double r;
  if (!raster_band_nodata_value(rast, band, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
uint8 * raster_band_pixels_w(const Raster * rast, int band, size_t * size_out) {
  return raster_band_pixels(rast, band, size_out);
}

EMSCRIPTEN_KEEPALIVE
int64 bandstats_count_w(const BandStats * stats) {
  return bandstats_count(stats);
}

EMSCRIPTEN_KEEPALIVE
int bandstats_sum_w(const BandStats * stats, double *_out) {
  double r;
  if (!bandstats_sum(stats, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int bandstats_mean_w(const BandStats * stats, double *_out) {
  double r;
  if (!bandstats_mean(stats, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int bandstats_stddev_w(const BandStats * stats, double *_out) {
  double r;
  if (!bandstats_stddev(stats, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int bandstats_min_w(const BandStats * stats, double *_out) {
  double r;
  if (!bandstats_min(stats, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int bandstats_max_w(const BandStats * stats, double *_out) {
  double r;
  if (!bandstats_max(stats, &r)) return 0;
  *_out = (double) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
BandStats * bandstats_in_w(const char * str) {
  return bandstats_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * bandstats_out_w(const BandStats * stats, size_t * size_out) {
  return bandstats_out(stats, size_out);
}

EMSCRIPTEN_KEEPALIVE
BandStats * bandstats_copy_w(const BandStats * stats) {
  return bandstats_copy(stats);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_clip_w(const Raster * rast, const int * bands, int nbands, const GSERIALIZED * gs, const double * nodata, int nnodata, int crop, int touched) {
  return raster_clip(rast, bands, nbands, gs, nodata, nnodata, (bool) crop, (bool) touched);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_transform_w(const Raster * rast, int32 srid, const char * algorithm, double max_err, double scale_x, double scale_y) {
  return raster_transform(rast, srid, algorithm, max_err, scale_x, scale_y);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_transform_pipeline_w(const Raster * rast, const char * pipelinestr, int32 srid, int is_forward, const char * algorithm, double max_err, double scale_x, double scale_y) {
  return raster_transform_pipeline(rast, pipelinestr, srid, (bool) is_forward, algorithm, max_err, scale_x, scale_y);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_transform_raster_w(const Raster * rast, const Raster * alignto, const char * algorithm, double max_err) {
  return raster_transform_raster(rast, alignto, algorithm, max_err);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_rescale_w(const Raster * rast, double scale_x, double scale_y, const char * algorithm, double max_err) {
  return raster_rescale(rast, scale_x, scale_y, algorithm, max_err);
}

EMSCRIPTEN_KEEPALIVE
GeomVal * raster_dump_as_polygons_w(const Raster * rast, int band, int exclude_nodata, int * count) {
  return raster_dump_as_polygons(rast, band, (bool) exclude_nodata, count);
}

EMSCRIPTEN_KEEPALIVE
double * raster_dump_values_w(const Raster * rast, int band, int exclude_nodata, bool ** nodata, int * count) {
  return raster_dump_values(rast, band, (bool) exclude_nodata, nodata, count);
}

EMSCRIPTEN_KEEPALIVE
Pixel * raster_pixel_as_points_w(const Raster * rast, int band, int exclude_nodata, int * count) {
  return raster_pixel_as_points(rast, band, (bool) exclude_nodata, count);
}

EMSCRIPTEN_KEEPALIVE
BandStats * raster_summary_stats_w(const Raster * rast, int band, int exclude_nodata) {
  return raster_summary_stats(rast, band, (bool) exclude_nodata);
}

EMSCRIPTEN_KEEPALIVE
ValueCount * raster_value_count_w(const Raster * rast, int band, int exclude_nodata, const double * searchvalues, int nsearch, double roundto, int * count) {
  return raster_value_count(rast, band, (bool) exclude_nodata, searchvalues, nsearch, roundto, count);
}

EMSCRIPTEN_KEEPALIVE
uint32 raster_value_count_value_w(const Raster * rast, int band, int exclude_nodata, double searchvalue, double roundto) {
  return raster_value_count_value(rast, band, (bool) exclude_nodata, searchvalue, roundto);
}

EMSCRIPTEN_KEEPALIVE
double raster_value_percent_value_w(const Raster * rast, int band, int exclude_nodata, double searchvalue, double roundto) {
  return raster_value_percent_value(rast, band, (bool) exclude_nodata, searchvalue, roundto);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_set_values_w(const Raster * rast, int band, int x, int y, int width, int height, const double * values, const bool * nodata, const bool * noset, int nosetwidth, int nosetheight, int count, int keepnodata) {
  return raster_set_values(rast, band, x, y, width, height, values, nodata, noset, nosetwidth, nosetheight, count, (bool) keepnodata);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_reclass_w(const Raster * rast, int band, const char * expr, const char * pixeltype, int has_nodata, double nodataval) {
  return raster_reclass(rast, band, expr, pixeltype, (bool) has_nodata, nodataval);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_slope_w(const Raster * rast, int band, const Raster * customextent, const char * pixeltype, const char * units, double scale, int interpolate_nodata) {
  return raster_slope(rast, band, customextent, pixeltype, units, scale, (bool) interpolate_nodata);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_tpi_w(const Raster * rast, int band, const Raster * customextent, const char * pixeltype, int interpolate_nodata) {
  return raster_tpi(rast, band, customextent, pixeltype, (bool) interpolate_nodata);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_tri_w(const Raster * rast, int band, const Raster * customextent, const char * pixeltype, int interpolate_nodata) {
  return raster_tri(rast, band, customextent, pixeltype, (bool) interpolate_nodata);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_map_algebra_w(const Raster * rast, int band, const char * stat, const char * pixeltype, const char * extenttype, const Raster * customextent, int32 distancex, int32 distancey) {
  return raster_map_algebra(rast, band, stat, pixeltype, extenttype, customextent, distancex, distancey);
}

EMSCRIPTEN_KEEPALIVE
void geomval_arr_free_w(GeomVal * gvarr, int count) {
  geomval_arr_free(gvarr, count);
}

EMSCRIPTEN_KEEPALIVE
void pixel_arr_free_w(Pixel * pixarr, int count) {
  pixel_arr_free(pixarr, count);
}

EMSCRIPTEN_KEEPALIVE
Raster * add_float_raster_w(double d, const Raster * rast) {
  return add_float_raster(d, rast);
}

EMSCRIPTEN_KEEPALIVE
Raster * add_raster_float_w(const Raster * rast, double d) {
  return add_raster_float(rast, d);
}

EMSCRIPTEN_KEEPALIVE
Raster * add_raster_raster_w(const Raster * rast1, const Raster * rast2) {
  return add_raster_raster(rast1, rast2);
}

EMSCRIPTEN_KEEPALIVE
Raster * div_float_raster_w(double d, const Raster * rast) {
  return div_float_raster(d, rast);
}

EMSCRIPTEN_KEEPALIVE
Raster * div_raster_float_w(const Raster * rast, double d) {
  return div_raster_float(rast, d);
}

EMSCRIPTEN_KEEPALIVE
Raster * div_raster_raster_w(const Raster * rast1, const Raster * rast2) {
  return div_raster_raster(rast1, rast2);
}

EMSCRIPTEN_KEEPALIVE
Raster * mul_float_raster_w(double d, const Raster * rast) {
  return mul_float_raster(d, rast);
}

EMSCRIPTEN_KEEPALIVE
Raster * mul_raster_float_w(const Raster * rast, double d) {
  return mul_raster_float(rast, d);
}

EMSCRIPTEN_KEEPALIVE
Raster * mul_raster_raster_w(const Raster * rast1, const Raster * rast2) {
  return mul_raster_raster(rast1, rast2);
}

EMSCRIPTEN_KEEPALIVE
Raster * sub_float_raster_w(double d, const Raster * rast) {
  return sub_float_raster(d, rast);
}

EMSCRIPTEN_KEEPALIVE
Raster * sub_raster_float_w(const Raster * rast, double d) {
  return sub_raster_float(rast, d);
}

EMSCRIPTEN_KEEPALIVE
Raster * sub_raster_raster_w(const Raster * rast1, const Raster * rast2) {
  return sub_raster_raster(rast1, rast2);
}

EMSCRIPTEN_KEEPALIVE
int raster_same_alignment_w(const Raster * rast1, const Raster * rast2) {
  return (int) raster_same_alignment(rast1, rast2);
}

EMSCRIPTEN_KEEPALIVE
char * raster_not_same_alignment_reason_w(const Raster * rast1, const Raster * rast2, size_t * size_out) {
  return raster_not_same_alignment_reason(rast1, rast2, size_out);
}

EMSCRIPTEN_KEEPALIVE
RasterAlignState * raster_same_alignment_combinefn_w(RasterAlignState * state1, const RasterAlignState * state2) {
  return raster_same_alignment_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
int raster_same_alignment_finalfn_w(RasterAlignState * state) {
  return (int) raster_same_alignment_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
RasterAlignState * raster_same_alignment_transfn_w(RasterAlignState * state, const Raster * rast) {
  return raster_same_alignment_transfn(state, rast);
}

EMSCRIPTEN_KEEPALIVE
RasterStatsState * raster_summary_stats_combinefn_w(RasterStatsState * state1, const RasterStatsState * state2) {
  return raster_summary_stats_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
BandStats * raster_summary_stats_finalfn_w(RasterStatsState * state) {
  return raster_summary_stats_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
RasterStatsState * raster_summary_stats_transfn_w(RasterStatsState * state, const Raster * rast, int band, int exclude_nodata) {
  return raster_summary_stats_transfn(state, rast, band, (bool) exclude_nodata);
}

EMSCRIPTEN_KEEPALIVE
RasterUnionState * raster_union_combinefn_w(RasterUnionState * state1, const RasterUnionState * state2) {
  return raster_union_combinefn(state1, state2);
}

EMSCRIPTEN_KEEPALIVE
Raster * raster_union_finalfn_w(RasterUnionState * state) {
  return raster_union_finalfn(state);
}

EMSCRIPTEN_KEEPALIVE
RasterUnionState * raster_union_transfn_w(RasterUnionState * state, const Raster * rast, int band, const char * uniontype) {
  return raster_union_transfn(state, rast, band, uniontype);
}

EMSCRIPTEN_KEEPALIVE
RasterAlignState * rasteralignstate_deserialize_w(const uint8 * bytes, size_t size) {
  return rasteralignstate_deserialize(bytes, size);
}

EMSCRIPTEN_KEEPALIVE
uint8 * rasteralignstate_serialize_w(const RasterAlignState * state, size_t * size_out) {
  return rasteralignstate_serialize(state, size_out);
}

EMSCRIPTEN_KEEPALIVE
RasterStatsState * rasterstatsstate_deserialize_w(const uint8 * bytes, size_t size) {
  return rasterstatsstate_deserialize(bytes, size);
}

EMSCRIPTEN_KEEPALIVE
uint8 * rasterstatsstate_serialize_w(const RasterStatsState * state, size_t * size_out) {
  return rasterstatsstate_serialize(state, size_out);
}

EMSCRIPTEN_KEEPALIVE
RasterUnionState * rasterunionstate_deserialize_w(const uint8 * bytes, size_t size) {
  return rasterunionstate_deserialize(bytes, size);
}

EMSCRIPTEN_KEEPALIVE
uint8 * rasterunionstate_serialize_w(const RasterUnionState * state, size_t * size_out) {
  return rasterunionstate_serialize(state, size_out);
}

EMSCRIPTEN_KEEPALIVE
STBox * raquet_to_stbox_w(const Raquet * rq) {
  return raquet_to_stbox(rq);
}

EMSCRIPTEN_KEEPALIVE
STBox * raster_to_stbox_w(const Raster * rast) {
  return raster_to_stbox(rast);
}

EMSCRIPTEN_KEEPALIVE
int raster_eq_w(const Raster * rast1, const Raster * rast2) {
  return (int) raster_eq(rast1, rast2);
}

EMSCRIPTEN_KEEPALIVE
int raster_ne_w(const Raster * rast1, const Raster * rast2) {
  return (int) raster_ne(rast1, rast2);
}

EMSCRIPTEN_KEEPALIVE
uint32 raster_hash_w(const Raster * rast) {
  return raster_hash(rast);
}

EMSCRIPTEN_KEEPALIVE
uint64 raster_hash_extended_w(const Raster * rast, uint64 seed) {
  return raster_hash_extended(rast, seed);
}

EMSCRIPTEN_KEEPALIVE
int raquet_cmp_w(const Raquet * rq1, const Raquet * rq2) {
  return raquet_cmp(rq1, rq2);
}

EMSCRIPTEN_KEEPALIVE
int raquet_eq_w(const Raquet * rq1, const Raquet * rq2) {
  return (int) raquet_eq(rq1, rq2);
}

EMSCRIPTEN_KEEPALIVE
int raquet_ne_w(const Raquet * rq1, const Raquet * rq2) {
  return (int) raquet_ne(rq1, rq2);
}

EMSCRIPTEN_KEEPALIVE
int raquet_lt_w(const Raquet * rq1, const Raquet * rq2) {
  return (int) raquet_lt(rq1, rq2);
}

EMSCRIPTEN_KEEPALIVE
int raquet_le_w(const Raquet * rq1, const Raquet * rq2) {
  return (int) raquet_le(rq1, rq2);
}

EMSCRIPTEN_KEEPALIVE
int raquet_ge_w(const Raquet * rq1, const Raquet * rq2) {
  return (int) raquet_ge(rq1, rq2);
}

EMSCRIPTEN_KEEPALIVE
int raquet_gt_w(const Raquet * rq1, const Raquet * rq2) {
  return (int) raquet_gt(rq1, rq2);
}

EMSCRIPTEN_KEEPALIVE
uint8 * raquet_sortkey_w(const Raquet * rq, size_t * size) {
  return raquet_sortkey(rq, size);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_value_w(const Temporal * traj, const Raster * rast, int band, int exclude_nodata, const char * resample) {
  return raster_value(traj, rast, band, (bool) exclude_nodata, resample);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_at_value_w(const Temporal * traj, const Raster * rast, int band, const Span * vspan) {
  return raster_at_value(traj, rast, band, vspan);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_minus_value_w(const Temporal * traj, const Raster * rast, int band, const Span * vspan) {
  return raster_minus_value(traj, rast, band, vspan);
}

EMSCRIPTEN_KEEPALIVE
int eraster_value_w(const Temporal * traj, const Raster * rast, int band, const Span * vspan) {
  return eraster_value(traj, rast, band, vspan);
}

EMSCRIPTEN_KEEPALIVE
int araster_value_w(const Temporal * traj, const Raster * rast, int band, const Span * vspan) {
  return araster_value(traj, rast, band, vspan);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_value_gdal_w(const Temporal * traj, const char * path, int band) {
  return raster_value_gdal(traj, path, band);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_at_value_gdal_w(const Temporal * traj, const char * path, int band, const Span * vspan) {
  return raster_at_value_gdal(traj, path, band, vspan);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_minus_value_gdal_w(const Temporal * traj, const char * path, int band, const Span * vspan) {
  return raster_minus_value_gdal(traj, path, band, vspan);
}

EMSCRIPTEN_KEEPALIVE
int eraster_value_gdal_w(const Temporal * traj, const char * path, int band, const Span * vspan) {
  return eraster_value_gdal(traj, path, band, vspan);
}

EMSCRIPTEN_KEEPALIVE
int araster_value_gdal_w(const Temporal * traj, const char * path, int band, const Span * vspan) {
  return araster_value_gdal(traj, path, band, vspan);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_tile_value_quadbin_w(const Temporal * traj, const uint8 * pixels, size_t pixels_size, int32 width, int32 height, uint64_t quadbin, MeosPixType pixtype, double nodata, int has_nodata) {
  return raster_tile_value_quadbin(traj, pixels, pixels_size, width, height, quadbin, pixtype, nodata, (bool) has_nodata);
}

EMSCRIPTEN_KEEPALIVE
char * tfloat_as_coveragejson_w(const Temporal * temp, const Temporal * traj, size_t * size_out) {
  return tfloat_as_coveragejson(temp, traj, size_out);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_tile_value_w(const Temporal * traj, const Raquet * rq) {
  return raster_tile_value(traj, rq);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_tile_value_array_w(const Temporal * traj, const Raquet ** rqarr, int count) {
  return raster_tile_value_array(traj, rqarr, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_tile_at_value_w(const Temporal * traj, const Raquet * rq, const Span * vspan) {
  return raster_tile_at_value(traj, rq, vspan);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_tile_minus_value_w(const Temporal * traj, const Raquet * rq, const Span * vspan) {
  return raster_tile_minus_value(traj, rq, vspan);
}

EMSCRIPTEN_KEEPALIVE
int eraster_tile_value_w(const Temporal * traj, const Raquet * rq, const Span * vspan) {
  return eraster_tile_value(traj, rq, vspan);
}

EMSCRIPTEN_KEEPALIVE
int araster_tile_value_w(const Temporal * traj, const Raquet * rq, const Span * vspan) {
  return araster_tile_value(traj, rq, vspan);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_tile_at_value_array_w(const Temporal * traj, const Raquet ** rqarr, int count, const Span * vspan) {
  return raster_tile_at_value_array(traj, rqarr, count, vspan);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_tile_minus_value_array_w(const Temporal * traj, const Raquet ** rqarr, int count, const Span * vspan) {
  return raster_tile_minus_value_array(traj, rqarr, count, vspan);
}

EMSCRIPTEN_KEEPALIVE
int eraster_tile_value_array_w(const Temporal * traj, const Raquet ** rqarr, int count, const Span * vspan) {
  return eraster_tile_value_array(traj, rqarr, count, vspan);
}

EMSCRIPTEN_KEEPALIVE
int araster_tile_value_array_w(const Temporal * traj, const Raquet ** rqarr, int count, const Span * vspan) {
  return araster_tile_value_array(traj, rqarr, count, vspan);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_value_series_w(const Temporal * traj, const Raster ** rasts, const Span * spans, int count, int band) {
  return raster_value_series(traj, rasts, spans, count, band);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_at_value_series_w(const Temporal * traj, const Raster ** rasts, const Span * spans, int count, int band, const Span * vspan) {
  return raster_at_value_series(traj, rasts, spans, count, band, vspan);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_minus_value_series_w(const Temporal * traj, const Raster ** rasts, const Span * spans, int count, int band, const Span * vspan) {
  return raster_minus_value_series(traj, rasts, spans, count, band, vspan);
}

EMSCRIPTEN_KEEPALIVE
int eraster_value_series_w(const Temporal * traj, const Raster ** rasts, const Span * spans, int count, int band, const Span * vspan) {
  return eraster_value_series(traj, rasts, spans, count, band, vspan);
}

EMSCRIPTEN_KEEPALIVE
int araster_value_series_w(const Temporal * traj, const Raster ** rasts, const Span * spans, int count, int band, const Span * vspan) {
  return araster_value_series(traj, rasts, spans, count, band, vspan);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_tile_value_series_w(const Temporal * traj, const Raquet ** rqarr, const Span * spans, int count) {
  return raster_tile_value_series(traj, rqarr, spans, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_tile_at_value_series_w(const Temporal * traj, const Raquet ** rqarr, const Span * spans, int count, const Span * vspan) {
  return raster_tile_at_value_series(traj, rqarr, spans, count, vspan);
}

EMSCRIPTEN_KEEPALIVE
Temporal * raster_tile_minus_value_series_w(const Temporal * traj, const Raquet ** rqarr, const Span * spans, int count, const Span * vspan) {
  return raster_tile_minus_value_series(traj, rqarr, spans, count, vspan);
}

EMSCRIPTEN_KEEPALIVE
int eraster_tile_value_series_w(const Temporal * traj, const Raquet ** rqarr, const Span * spans, int count, const Span * vspan) {
  return eraster_tile_value_series(traj, rqarr, spans, count, vspan);
}

EMSCRIPTEN_KEEPALIVE
int araster_tile_value_series_w(const Temporal * traj, const Raquet ** rqarr, const Span * spans, int count, const Span * vspan) {
  return araster_tile_value_series(traj, rqarr, spans, count, vspan);
}


/* === meos_rgeo.h === */

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_in_w(const char * str) {
  return trgeometry_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_from_mfjson_w(const char * mfjson) {
  return trgeometry_from_mfjson(mfjson);
}

EMSCRIPTEN_KEEPALIVE
char * trgeometry_out_w(const Temporal * temp, int maxdd, size_t * size_out) {
  return trgeometry_out(temp, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * trgeometry_as_text_w(const Temporal * temp, int maxdd, size_t * size_out) {
  return trgeometry_as_text(temp, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
char * trgeometry_as_ewkt_w(const Temporal * temp, int maxdd, size_t * size_out) {
  return trgeometry_as_ewkt(temp, maxdd, size_out);
}

EMSCRIPTEN_KEEPALIVE
TInstant * trgeometryinst_make_w(const GSERIALIZED * geom, const Pose * pose, long long t) {
  return trgeometryinst_make(geom, pose, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
TSequence * trgeometryseq_make_w(const GSERIALIZED * geom, TInstant ** instants, int count, int lower_inc, int upper_inc, interpType interp, int normalize) {
  return trgeometryseq_make(geom, instants, count, (bool) lower_inc, (bool) upper_inc, interp, (bool) normalize);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * trgeometryseqset_make_w(const GSERIALIZED * geom, TSequence ** sequences, int count, int normalize) {
  return trgeometryseqset_make(geom, sequences, count, (bool) normalize);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * trgeometryseqset_make_gaps_w(const GSERIALIZED * geom, TInstant ** instants, int count, interpType interp, const Interval * maxt, double maxdist) {
  return trgeometryseqset_make_gaps(geom, instants, count, interp, maxt, maxdist);
}

EMSCRIPTEN_KEEPALIVE
Temporal * geometry_tpose_to_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return geometry_tpose_to_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_to_tpose_w(const Temporal * temp) {
  return trgeometry_to_tpose(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_to_tgeompoint_w(const Temporal * temp) {
  return trgeometry_to_tgeompoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_to_tgeogpoint_w(const Temporal * temp) {
  return trgeometry_to_tgeogpoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_to_tgeometry_w(const Temporal * temp) {
  return trgeometry_to_tgeometry(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_to_tgeography_w(const Temporal * temp) {
  return trgeometry_to_tgeography(temp);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * trgeometry_end_value_w(const Temporal * temp) {
  return trgeometry_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * trgeometry_geom_w(const Temporal * temp) {
  return trgeometry_geom(temp);
}

EMSCRIPTEN_KEEPALIVE
Set * trgeometry_points_w(const Temporal * temp) {
  return trgeometry_points(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_yaw_w(const Temporal * temp) {
  return trgeometry_yaw(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_pitch_w(const Temporal * temp) {
  return trgeometry_pitch(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_roll_w(const Temporal * temp) {
  return trgeometry_roll(temp);
}

EMSCRIPTEN_KEEPALIVE
double trgeometry_space_time_volume_w(const Temporal * temp) {
  return trgeometry_space_time_volume(temp);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * trgeometry_start_value_w(const Temporal * temp) {
  return trgeometry_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
Pose * trgeometry_value_w(const Temporal * temp) {
  return trgeometry_value(temp);
}

EMSCRIPTEN_KEEPALIVE
Pose ** trgeometry_values_w(const Temporal * temp, int * count) {
  return trgeometry_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** trgeometry_unnest_w(const Temporal * temp, GSERIALIZED *** values, int * count) {
  return trgeometry_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
int trgeometry_value_n_w(const Temporal * temp, int n, GSERIALIZED * *_out) {
  GSERIALIZED * r;
  if (!trgeometry_value_n(temp, n, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
int trgeometry_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, GSERIALIZED * *_out) {
  GSERIALIZED * r;
  if (!trgeometry_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * trgeometry_traversed_area_w(const Temporal * temp, int unary_union) {
  return trgeometry_traversed_area(temp, (bool) unary_union);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_centroid_w(const Temporal * temp) {
  return trgeometry_centroid(temp);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * trgeometry_convex_hull_w(const Temporal * temp) {
  return trgeometry_convex_hull(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_body_point_trajectory_w(const Temporal * temp, const GSERIALIZED * gs) {
  return trgeometry_body_point_trajectory(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
STBox * trgeometry_space_boxes_w(const Temporal * temp, double xsize, double ysize, double zsize, const GSERIALIZED * sorigin, int bitmatrix, int border_inc, int * count) {
  return trgeometry_space_boxes(temp, xsize, ysize, zsize, sorigin, (bool) bitmatrix, (bool) border_inc, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * trgeometry_time_boxes_w(const Temporal * temp, const Interval * duration, long long torigin, int bitmatrix, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  STBox * _r = trgeometry_time_boxes(temp, duration, (TimestampTz) torigin, (bool) bitmatrix, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
STBox * trgeometry_space_time_boxes_w(const Temporal * temp, double xsize, double ysize, double zsize, const Interval * duration, const GSERIALIZED * sorigin, long long torigin, int bitmatrix, int border_inc, const char * zone, int * count) {
  text *_txt_zone = cstring_to_text(zone);
  STBox * _r = trgeometry_space_time_boxes(temp, xsize, ysize, zsize, duration, sorigin, (TimestampTz) torigin, (bool) bitmatrix, (bool) border_inc, _txt_zone, count);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
STBox * trgeometry_stboxes_w(const Temporal * temp, int * count) {
  return trgeometry_stboxes(temp, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * trgeometry_split_n_stboxes_w(const Temporal * temp, int box_count, int * count) {
  return trgeometry_split_n_stboxes(temp, box_count, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * trgeometry_merge_each_n_stboxes_w(const Temporal * temp, int elem_count, int * count) {
  return trgeometry_merge_each_n_stboxes(temp, elem_count, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * trgeometry_merge_n_stboxes_w(const Temporal * temp, int box_count, int * count) {
  return trgeometry_merge_n_stboxes(temp, box_count, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * trgeometry_merge_query_stboxes_w(const Temporal * temp, const STBox * query, int * count) {
  return trgeometry_merge_query_stboxes(temp, query, count);
}

EMSCRIPTEN_KEEPALIVE
STBox * trgeometry_split_each_n_stboxes_w(const Temporal * temp, int elem_count, int * count) {
  return trgeometry_split_each_n_stboxes(temp, elem_count, count);
}

EMSCRIPTEN_KEEPALIVE
double trgeometry_length_w(const Temporal * temp) {
  return trgeometry_length(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_cumulative_length_w(const Temporal * temp) {
  return trgeometry_cumulative_length(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_angular_speed_w(const Temporal * temp) {
  return trgeometry_angular_speed(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_speed_w(const Temporal * temp) {
  return trgeometry_speed(temp);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * trgeometry_twcentroid_w(const Temporal * temp) {
  return trgeometry_twcentroid(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_force2d_w(const Temporal * temp) {
  return trgeometry_force2d(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_rotate_w(const Temporal * temp, double angle, double x0, double y0) {
  return trgeometry_rotate(temp, angle, x0, y0);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_rotate_x_w(const Temporal * temp, double angle) {
  return trgeometry_rotate_x(temp, angle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_rotate_y_w(const Temporal * temp, double angle) {
  return trgeometry_rotate_y(temp, angle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_rotate_z_w(const Temporal * temp, double angle) {
  return trgeometry_rotate_z(temp, angle);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_translate_w(const Temporal * temp, double deltax, double deltay, double deltaz) {
  return trgeometry_translate(temp, deltax, deltay, deltaz);
}

EMSCRIPTEN_KEEPALIVE
TInstant * trgeometry_as_tinstant_w(const Temporal * temp) {
  return trgeometry_as_tinstant(temp);
}

EMSCRIPTEN_KEEPALIVE
TSequence * trgeometry_as_tsequence_w(const Temporal * temp, interpType interp) {
  return trgeometry_as_tsequence(temp, interp);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * trgeometry_as_tsequenceset_w(const Temporal * temp, interpType interp) {
  return trgeometry_as_tsequenceset(temp, interp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_at_geom_w(const Temporal * temp, const GSERIALIZED * gs) {
  return trgeometry_at_geom(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_minus_geom_w(const Temporal * temp, const GSERIALIZED * gs) {
  return trgeometry_minus_geom(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_at_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return trgeometry_at_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_minus_stbox_w(const Temporal * temp, const STBox * bbox, int border_inc) {
  return trgeometry_minus_stbox(temp, bbox, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_at_value_w(const Temporal * temp, const Pose * pose) {
  return trgeometry_at_value(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
Temporal * trgeometry_minus_value_w(const Temporal * temp, const Pose * pose) {
  return trgeometry_minus_value(temp, pose);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tdistance_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_trgeometry_tpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return tdistance_trgeometry_tpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdistance_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return tdistance_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
double nad_stbox_trgeometry_w(const STBox * bbox, const Temporal * temp) {
  return nad_stbox_trgeometry(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
double nad_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return nad_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
double nad_trgeometry_stbox_w(const Temporal * temp, const STBox * bbox) {
  return nad_trgeometry_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
double nad_trgeometry_tpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return nad_trgeometry_tpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
double nad_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return nad_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return nai_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_trgeometry_tpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return nai_trgeometry_tpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
TInstant * nai_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return nai_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return shortestline_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_trgeometry_tpoint_w(const Temporal * temp1, const Temporal * temp2) {
  return shortestline_trgeometry_tpoint(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * shortestline_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return shortestline_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcontains_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tcontains_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcontains_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tcontains_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcontains_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return tcontains_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcovers_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tcovers_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcovers_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tcovers_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tcovers_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return tcovers_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdisjoint_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tdisjoint_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdisjoint_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tdisjoint_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdisjoint_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return tdisjoint_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tintersects_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tintersects_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tintersects_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tintersects_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tintersects_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return tintersects_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttouches_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return ttouches_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttouches_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return ttouches_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ttouches_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return ttouches_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdwithin_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp, double dist) {
  return tdwithin_geo_trgeometry(gs, temp, dist);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdwithin_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs, double dist) {
  return tdwithin_trgeometry_geo(temp, gs, dist);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tdwithin_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2, double dist) {
  return tdwithin_trgeometry_trgeometry(temp1, temp2, dist);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return always_eq_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return always_eq_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return always_eq_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return always_ne_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return always_ne_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ne_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_stbox_trgeometry_w(const STBox * bbox, const Temporal * temp) {
  return always_overlaps_stbox_trgeometry(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_overlaps_trgeometry_stbox_w(const Temporal * temp, const STBox * bbox) {
  return always_overlaps_trgeometry_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return ever_eq_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return ever_eq_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_eq_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return ever_ne_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return ever_ne_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ne_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_stbox_trgeometry_w(const STBox * bbox, const Temporal * temp) {
  return ever_overlaps_stbox_trgeometry(bbox, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_overlaps_trgeometry_stbox_w(const Temporal * temp, const STBox * bbox) {
  return ever_overlaps_trgeometry_stbox(temp, bbox);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return teq_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return teq_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return tne_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return tne_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int econtains_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return econtains_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int acontains_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return acontains_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int econtains_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return econtains_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int acontains_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return acontains_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int econtains_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return econtains_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int acontains_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return acontains_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ecovers_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return ecovers_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int acovers_geo_trgeometry_w(const GSERIALIZED * gs, const Temporal * temp) {
  return acovers_geo_trgeometry(gs, temp);
}

EMSCRIPTEN_KEEPALIVE
int ecovers_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return ecovers_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int acovers_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return acovers_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int ecovers_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return ecovers_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int acovers_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return acovers_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int edisjoint_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return edisjoint_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int adisjoint_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return adisjoint_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int eintersects_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return eintersects_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int aintersects_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return aintersects_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int etouches_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return etouches_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int atouches_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs) {
  return atouches_trgeometry_geo(temp, gs);
}

EMSCRIPTEN_KEEPALIVE
int etouches_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return etouches_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int atouches_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return atouches_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int edwithin_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs, double dist) {
  return edwithin_trgeometry_geo(temp, gs, dist);
}

EMSCRIPTEN_KEEPALIVE
int adwithin_trgeometry_geo_w(const Temporal * temp, const GSERIALIZED * gs, double dist) {
  return adwithin_trgeometry_geo(temp, gs, dist);
}

EMSCRIPTEN_KEEPALIVE
int edisjoint_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return edisjoint_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int adisjoint_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return adisjoint_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int eintersects_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return eintersects_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int aintersects_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2) {
  return aintersects_trgeometry_trgeometry(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int edwithin_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2, double dist) {
  return edwithin_trgeometry_trgeometry(temp1, temp2, dist);
}

EMSCRIPTEN_KEEPALIVE
int adwithin_trgeometry_trgeometry_w(const Temporal * temp1, const Temporal * temp2, double dist) {
  return adwithin_trgeometry_trgeometry(temp1, temp2, dist);
}


/* === meos_s2cell.h === */

EMSCRIPTEN_KEEPALIVE
char * s2cell_as_hexwkb_w(uint64_t cell, uint8 variant, size_t * size_out) {
  return s2cell_as_hexwkb(cell, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint8 * s2cell_as_wkb_w(uint64_t cell, uint8 variant, size_t * size_out) {
  return s2cell_as_wkb(cell, variant, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint64_t s2cell_from_hexwkb_w(const char * hexwkb) {
  return s2cell_from_hexwkb(hexwkb);
}

EMSCRIPTEN_KEEPALIVE
uint64_t s2cell_from_wkb_w(const uint8 * wkb, size_t size) {
  return s2cell_from_wkb(wkb, size);
}

EMSCRIPTEN_KEEPALIVE
uint64_t s2cell_in_w(const char * str) {
  return s2cell_in(str);
}

EMSCRIPTEN_KEEPALIVE
uint64_t bigint_to_s2cell_w(int64 i) {
  return bigint_to_s2cell(i);
}

EMSCRIPTEN_KEEPALIVE
char * s2cell_out_w(uint64_t cell, size_t * size_out) {
  return s2cell_out(cell, size_out);
}

EMSCRIPTEN_KEEPALIVE
int s2cell_eq_w(uint64_t a, uint64_t b) {
  return (int) s2cell_eq(a, b);
}

EMSCRIPTEN_KEEPALIVE
int s2cell_ne_w(uint64_t a, uint64_t b) {
  return (int) s2cell_ne(a, b);
}

EMSCRIPTEN_KEEPALIVE
int s2cell_lt_w(uint64_t a, uint64_t b) {
  return (int) s2cell_lt(a, b);
}

EMSCRIPTEN_KEEPALIVE
int s2cell_le_w(uint64_t a, uint64_t b) {
  return (int) s2cell_le(a, b);
}

EMSCRIPTEN_KEEPALIVE
int s2cell_gt_w(uint64_t a, uint64_t b) {
  return (int) s2cell_gt(a, b);
}

EMSCRIPTEN_KEEPALIVE
int s2cell_ge_w(uint64_t a, uint64_t b) {
  return (int) s2cell_ge(a, b);
}

EMSCRIPTEN_KEEPALIVE
int s2cell_cmp_w(uint64_t a, uint64_t b) {
  return s2cell_cmp(a, b);
}

EMSCRIPTEN_KEEPALIVE
uint32 s2cell_hash_w(uint64_t cell) {
  return s2cell_hash(cell);
}

EMSCRIPTEN_KEEPALIVE
uint64 s2cell_hash_extended_w(uint64_t cell, uint64 seed) {
  return s2cell_hash_extended(cell, seed);
}

EMSCRIPTEN_KEEPALIVE
int s2cell_is_valid_cell_w(uint64_t cell) {
  return (int) s2cell_is_valid_cell(cell);
}

EMSCRIPTEN_KEEPALIVE
char * s2cell_cell_to_token_w(uint64_t cell, size_t * size_out) {
  return s2cell_cell_to_token(cell, size_out);
}

EMSCRIPTEN_KEEPALIVE
uint64_t s2cell_token_to_cell_w(const char * token) {
  return s2cell_token_to_cell(token);
}

EMSCRIPTEN_KEEPALIVE
uint32 s2cell_get_resolution_w(uint64_t cell) {
  return s2cell_get_resolution(cell);
}

EMSCRIPTEN_KEEPALIVE
uint32 s2cell_get_face_w(uint64_t cell) {
  return s2cell_get_face(cell);
}

EMSCRIPTEN_KEEPALIVE
uint64_t s2cell_cell_to_parent_w(uint64_t cell, uint32 resolution) {
  return s2cell_cell_to_parent(cell, resolution);
}

EMSCRIPTEN_KEEPALIVE
uint64_t s2cell_cell_to_child_w(uint64_t cell, uint32 resolution, uint32 position) {
  return s2cell_cell_to_child(cell, resolution, position);
}

EMSCRIPTEN_KEEPALIVE
uint64_t * s2cell_cell_to_children_w(uint64_t cell, uint32 resolution, int * count) {
  return s2cell_cell_to_children(cell, resolution, count);
}

EMSCRIPTEN_KEEPALIVE
int s2cell_cell_contains_w(uint64_t cell, uint64_t other) {
  return (int) s2cell_cell_contains(cell, other);
}

EMSCRIPTEN_KEEPALIVE
int s2cell_common_ancestor_level_w(uint64_t a, uint64_t b) {
  return s2cell_common_ancestor_level(a, b);
}

EMSCRIPTEN_KEEPALIVE
uint64_t s2cell_range_min_w(uint64_t cell) {
  return s2cell_range_min(cell);
}

EMSCRIPTEN_KEEPALIVE
uint64_t s2cell_range_max_w(uint64_t cell) {
  return s2cell_range_max(cell);
}

EMSCRIPTEN_KEEPALIVE
uint64_t * s2cell_edge_neighbors_w(uint64_t cell, int * count) {
  return s2cell_edge_neighbors(cell, count);
}

EMSCRIPTEN_KEEPALIVE
uint64_t s2cell_point_to_cell_w(double longitude, double latitude, uint32 resolution) {
  return s2cell_point_to_cell(longitude, latitude, resolution);
}

EMSCRIPTEN_KEEPALIVE
double s2cell_cell_area_w(uint64_t cell) {
  return s2cell_cell_area(cell);
}

EMSCRIPTEN_KEEPALIVE
double s2cell_edge_length_w(uint64_t cell, uint32 edge) {
  return s2cell_edge_length(cell, edge);
}

EMSCRIPTEN_KEEPALIVE
uint64_t geo_to_s2cell_cell_w(const GSERIALIZED * point, int32 resolution) {
  return geo_to_s2cell_cell(point, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * geo_to_s2cell_set_w(const GSERIALIZED * gs, int32 resolution) {
  return geo_to_s2cell_set(gs, resolution);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * s2cell_cell_to_geogpoint_w(uint64_t cell) {
  return s2cell_cell_to_geogpoint(cell);
}

EMSCRIPTEN_KEEPALIVE
GSERIALIZED * s2cell_cell_to_geog_w(uint64_t cell) {
  return s2cell_cell_to_geog(cell);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_s2cellset_ts2cell_w(const Set * cells, const Temporal * temp) {
  return ever_eq_s2cellset_ts2cell(cells, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_s2cellset_ts2cell_w(const Set * cells, const Temporal * temp) {
  return always_eq_s2cellset_ts2cell(cells, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_ts2cell_s2cellset_w(const Temporal * temp, const Set * cells) {
  return ever_eq_ts2cell_s2cellset(temp, cells);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_ts2cell_s2cellset_w(const Temporal * temp, const Set * cells) {
  return always_eq_ts2cell_s2cellset(temp, cells);
}

EMSCRIPTEN_KEEPALIVE
STBox * s2cell_to_stbox_w(uint64_t cell) {
  return s2cell_to_stbox(cell);
}

EMSCRIPTEN_KEEPALIVE
STBox * s2cell_timestamptz_to_stbox_w(uint64_t cell, long long t) {
  return s2cell_timestamptz_to_stbox(cell, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
STBox * s2cell_tstzspan_to_stbox_w(uint64_t cell, const Span * s) {
  return s2cell_tstzspan_to_stbox(cell, s);
}

EMSCRIPTEN_KEEPALIVE
Set * s2cell_edge_neighbors_set_w(uint64_t cell) {
  return s2cell_edge_neighbors_set(cell);
}

EMSCRIPTEN_KEEPALIVE
Set * s2cell_cell_to_children_set_w(uint64_t cell, int resolution) {
  return s2cell_cell_to_children_set(cell, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * s2cellset_compact_cells_w(const Set * cells) {
  return s2cellset_compact_cells(cells);
}

EMSCRIPTEN_KEEPALIVE
Set * s2cellset_uncompact_cells_w(const Set * cells, int resolution) {
  return s2cellset_uncompact_cells(cells, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * s2cell_cell_to_cover_w(uint64_t cell, int resolution) {
  return s2cell_cell_to_cover(cell, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * s2cellset_cover_cells_w(const Set * cells, int resolution) {
  return s2cellset_cover_cells(cells, resolution);
}

EMSCRIPTEN_KEEPALIVE
Set * s2cellset_in_w(const char * str) {
  return s2cellset_in(str);
}

EMSCRIPTEN_KEEPALIVE
Set * s2cellset_make_w(const uint64_t * values, int count) {
  return s2cellset_make(values, count);
}

EMSCRIPTEN_KEEPALIVE
uint64_t s2cellset_end_value_w(const Set * s) {
  return s2cellset_end_value(s);
}

EMSCRIPTEN_KEEPALIVE
uint64_t s2cellset_start_value_w(const Set * s) {
  return s2cellset_start_value(s);
}

EMSCRIPTEN_KEEPALIVE
int s2cellset_value_n_w(const Set * s, int n, unsigned long long *_out) {
  uint64_t r;
  if (!s2cellset_value_n(s, n, &r)) return 0;
  *_out = (unsigned long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
uint64_t * s2cellset_values_w(const Set * s, int * count) {
  return s2cellset_values(s, count);
}

EMSCRIPTEN_KEEPALIVE
int contained_s2cell_set_w(uint64_t cell, const Set * s) {
  return (int) contained_s2cell_set(cell, s);
}

EMSCRIPTEN_KEEPALIVE
int contains_set_s2cell_w(const Set * s, uint64_t cell) {
  return (int) contains_set_s2cell(s, cell);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_s2cell_set_w(uint64_t cell, const Set * s) {
  return intersection_s2cell_set(cell, s);
}

EMSCRIPTEN_KEEPALIVE
Set * intersection_set_s2cell_w(const Set * s, uint64_t cell) {
  return intersection_set_s2cell(s, cell);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_s2cell_set_w(uint64_t cell, const Set * s) {
  return minus_s2cell_set(cell, s);
}

EMSCRIPTEN_KEEPALIVE
Set * minus_set_s2cell_w(const Set * s, uint64_t cell) {
  return minus_set_s2cell(s, cell);
}

EMSCRIPTEN_KEEPALIVE
Set * union_s2cell_set_w(uint64_t cell, const Set * s) {
  return union_s2cell_set(cell, s);
}

EMSCRIPTEN_KEEPALIVE
Set * union_set_s2cell_w(const Set * s, uint64_t cell) {
  return union_set_s2cell(s, cell);
}

EMSCRIPTEN_KEEPALIVE
Set * s2cell_union_transfn_w(Set * state, uint64_t cell) {
  return s2cell_union_transfn(state, cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ts2cell_in_w(const char * str) {
  return ts2cell_in(str);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ts2cell_from_mfjson_w(const char * mfjson) {
  return ts2cell_from_mfjson(mfjson);
}

EMSCRIPTEN_KEEPALIVE
TInstant * ts2cellinst_make_w(uint64_t value, long long t) {
  return ts2cellinst_make(value, (TimestampTz) t);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ts2cell_from_base_temp_w(uint64_t value, const Temporal * temp) {
  return ts2cell_from_base_temp(value, temp);
}

EMSCRIPTEN_KEEPALIVE
TSequence * ts2cellseq_from_base_tstzset_w(uint64_t value, const Set * s) {
  return ts2cellseq_from_base_tstzset(value, s);
}

EMSCRIPTEN_KEEPALIVE
TSequence * ts2cellseq_from_base_tstzspan_w(uint64_t value, const Span * s) {
  return ts2cellseq_from_base_tstzspan(value, s);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * ts2cellseqset_from_base_tstzspanset_w(uint64_t value, const SpanSet * ss) {
  return ts2cellseqset_from_base_tstzspanset(value, ss);
}

EMSCRIPTEN_KEEPALIVE
TSequence * ts2cellseq_make_w(const uint64_t * values, const TimestampTz * times, int count, int lower_inc, int upper_inc) {
  return ts2cellseq_make(values, times, count, (bool) lower_inc, (bool) upper_inc);
}

EMSCRIPTEN_KEEPALIVE
TSequenceSet * ts2cellseqset_make_w(const TSequence ** sequences, int count) {
  return ts2cellseqset_make(sequences, count);
}

EMSCRIPTEN_KEEPALIVE
uint64_t ts2cell_start_value_w(const Temporal * temp) {
  return ts2cell_start_value(temp);
}

EMSCRIPTEN_KEEPALIVE
uint64_t ts2cell_end_value_w(const Temporal * temp) {
  return ts2cell_end_value(temp);
}

EMSCRIPTEN_KEEPALIVE
uint64_t ts2cell_value_w(const Temporal * temp) {
  return ts2cell_value(temp);
}

EMSCRIPTEN_KEEPALIVE
int ts2cell_value_n_w(const Temporal * temp, int n, unsigned long long *_out) {
  uint64_t r;
  if (!ts2cell_value_n(temp, n, &r)) return 0;
  *_out = (unsigned long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
uint64_t * ts2cell_values_w(const Temporal * temp, int * count) {
  return ts2cell_values(temp, count);
}

EMSCRIPTEN_KEEPALIVE
SpanSet ** ts2cell_unnest_w(const Temporal * temp, uint64_t ** values, int * count) {
  return ts2cell_unnest(temp, values, count);
}

EMSCRIPTEN_KEEPALIVE
int ts2cell_value_at_timestamptz_w(const Temporal * temp, long long t, int strict, unsigned long long *_out) {
  uint64_t r;
  if (!ts2cell_value_at_timestamptz(temp, (TimestampTz) t, (bool) strict, &r)) return 0;
  *_out = (unsigned long long) r;
  return 1;
}

EMSCRIPTEN_KEEPALIVE
Set * s2cell_to_set_w(uint64_t cell) {
  return s2cell_to_set(cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tbigint_to_ts2cell_w(const Temporal * temp) {
  return tbigint_to_ts2cell(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ts2cell_to_tbigint_w(const Temporal * temp) {
  return ts2cell_to_tbigint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ts2cell_to_tgeompoint_w(const Temporal * temp) {
  return ts2cell_to_tgeompoint(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ts2cell_to_tgeometry_w(const Temporal * temp) {
  return ts2cell_to_tgeometry(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeogpoint_to_ts2cell_w(const Temporal * temp, int32 resolution, int border_inc) {
  return tgeogpoint_to_ts2cell(temp, resolution, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tgeompoint_to_ts2cell_w(const Temporal * temp, int32 resolution, int border_inc) {
  return tgeompoint_to_ts2cell(temp, resolution, (bool) border_inc);
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tgeogpoint_s2cell_split_w(const Temporal * temp, int32 resolution, int border_inc, uint64_t ** cells, int * count) {
  return tgeogpoint_s2cell_split(temp, resolution, (bool) border_inc, cells, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal ** tgeompoint_s2cell_split_w(const Temporal * temp, int32 resolution, int border_inc, uint64_t ** cells, int * count) {
  return tgeompoint_s2cell_split(temp, resolution, (bool) border_inc, cells, count);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ts2cell_at_value_w(const Temporal * temp, uint64_t cell) {
  return ts2cell_at_value(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ts2cell_minus_value_w(const Temporal * temp, uint64_t cell) {
  return ts2cell_minus_value(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_s2cell_ts2cell_w(uint64_t cell, const Temporal * temp) {
  return ever_eq_s2cell_ts2cell(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_ts2cell_s2cell_w(const Temporal * temp, uint64_t cell) {
  return ever_eq_ts2cell_s2cell(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_s2cell_ts2cell_w(uint64_t cell, const Temporal * temp) {
  return ever_ne_s2cell_ts2cell(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_ts2cell_s2cell_w(const Temporal * temp, uint64_t cell) {
  return ever_ne_ts2cell_s2cell(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_s2cell_ts2cell_w(uint64_t cell, const Temporal * temp) {
  return always_eq_s2cell_ts2cell(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_ts2cell_s2cell_w(const Temporal * temp, uint64_t cell) {
  return always_eq_ts2cell_s2cell(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_s2cell_ts2cell_w(uint64_t cell, const Temporal * temp) {
  return always_ne_s2cell_ts2cell(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_ts2cell_s2cell_w(const Temporal * temp, uint64_t cell) {
  return always_ne_ts2cell_s2cell(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
int ever_eq_ts2cell_ts2cell_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_eq_ts2cell_ts2cell(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int ever_ne_ts2cell_ts2cell_w(const Temporal * temp1, const Temporal * temp2) {
  return ever_ne_ts2cell_ts2cell(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_eq_ts2cell_ts2cell_w(const Temporal * temp1, const Temporal * temp2) {
  return always_eq_ts2cell_ts2cell(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
int always_ne_ts2cell_ts2cell_w(const Temporal * temp1, const Temporal * temp2) {
  return always_ne_ts2cell_ts2cell(temp1, temp2);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_s2cell_ts2cell_w(uint64_t cell, const Temporal * temp) {
  return teq_s2cell_ts2cell(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * teq_ts2cell_s2cell_w(const Temporal * temp, uint64_t cell) {
  return teq_ts2cell_s2cell(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_s2cell_ts2cell_w(uint64_t cell, const Temporal * temp) {
  return tne_s2cell_ts2cell(cell, temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * tne_ts2cell_s2cell_w(const Temporal * temp, uint64_t cell) {
  return tne_ts2cell_s2cell(temp, cell);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ts2cell_cell_to_token_w(const Temporal * temp) {
  return ts2cell_cell_to_token(temp);
}

EMSCRIPTEN_KEEPALIVE
Temporal * ts2cell_grid_distance_w(const Temporal * origin, const Temporal * dest) {
  return ts2cell_grid_distance(origin, dest);
}


/* === pg_bool.h === */

EMSCRIPTEN_KEEPALIVE
int bool_eq_w(int arg1, int arg2) {
  return (int) bool_eq((bool) arg1, (bool) arg2);
}

EMSCRIPTEN_KEEPALIVE
int bool_ge_w(int arg1, int arg2) {
  return (int) bool_ge((bool) arg1, (bool) arg2);
}

EMSCRIPTEN_KEEPALIVE
int bool_gt_w(int arg1, int arg2) {
  return (int) bool_gt((bool) arg1, (bool) arg2);
}

EMSCRIPTEN_KEEPALIVE
uint32 bool_hash_w(int arg) {
  return bool_hash((bool) arg);
}

EMSCRIPTEN_KEEPALIVE
uint64 bool_hash_extended_w(int arg, int64 seed) {
  return bool_hash_extended((bool) arg, seed);
}

EMSCRIPTEN_KEEPALIVE
int bool_le_w(int arg1, int arg2) {
  return (int) bool_le((bool) arg1, (bool) arg2);
}

EMSCRIPTEN_KEEPALIVE
int bool_lt_w(int arg1, int arg2) {
  return (int) bool_lt((bool) arg1, (bool) arg2);
}

EMSCRIPTEN_KEEPALIVE
int bool_ne_w(int arg1, int arg2) {
  return (int) bool_ne((bool) arg1, (bool) arg2);
}

EMSCRIPTEN_KEEPALIVE
char * bool_to_text_w(int b) {
  text *_t = bool_to_text((bool) b);
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}


/* === pg_date.h === */

EMSCRIPTEN_KEEPALIVE
DateADT add_date_int_w(DateADT date, int32 days) {
  return add_date_int(date, days);
}

EMSCRIPTEN_KEEPALIVE
long long add_date_interval_w(DateADT date, Interval * interv) {
  return add_date_interval(date, interv);
}

EMSCRIPTEN_KEEPALIVE
int32 cmp_date_timestamp_w(DateADT date, long long ts) {
  return cmp_date_timestamp(date, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
int cmp_date_date_w(DateADT date1, DateADT date2) {
  return cmp_date_date(date1, date2);
}

EMSCRIPTEN_KEEPALIVE
int32 cmp_date_timestamptz_w(DateADT date, long long tstz) {
  return cmp_date_timestamptz(date, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int32 cmp_timestamp_date_w(long long ts, DateADT date) {
  return cmp_timestamp_date((Timestamp) ts, date);
}

EMSCRIPTEN_KEEPALIVE
int32 cmp_timestamptz_date_w(long long tstz, DateADT date) {
  return cmp_timestamptz_date((TimestampTz) tstz, date);
}

EMSCRIPTEN_KEEPALIVE
uint32 date_hash_w(DateADT date) {
  return date_hash(date);
}

EMSCRIPTEN_KEEPALIVE
uint64 date_hash_extended_w(DateADT date, int64 seed) {
  return date_hash_extended(date, seed);
}

EMSCRIPTEN_KEEPALIVE
int date_is_finite_w(DateADT date) {
  return (int) date_is_finite(date);
}

EMSCRIPTEN_KEEPALIVE
DateADT date_larger_w(DateADT date1, DateADT date2) {
  return date_larger(date1, date2);
}

EMSCRIPTEN_KEEPALIVE
DateADT date_make_w(int year, int mon, int mday) {
  return date_make(year, mon, mday);
}

EMSCRIPTEN_KEEPALIVE
DateADT date_smaller_w(DateADT date1, DateADT date2) {
  return date_smaller(date1, date2);
}

EMSCRIPTEN_KEEPALIVE
long long date_time_to_timestamp_w(DateADT date, TimeADT time) {
  return date_time_to_timestamp(date, time);
}

EMSCRIPTEN_KEEPALIVE
long long date_to_timestamp_w(DateADT date) {
  return date_to_timestamp(date);
}

EMSCRIPTEN_KEEPALIVE
long long date_to_timestamptz_w(DateADT date) {
  return date_to_timestamptz(date);
}

EMSCRIPTEN_KEEPALIVE
int eq_date_date_w(DateADT date1, DateADT date2) {
  return (int) eq_date_date(date1, date2);
}

EMSCRIPTEN_KEEPALIVE
int eq_date_timestamp_w(DateADT date, long long ts) {
  return (int) eq_date_timestamp(date, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
int eq_date_timestamptz_w(DateADT date, long long tstz) {
  return (int) eq_date_timestamptz(date, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int eq_timestamp_date_w(long long ts, DateADT date) {
  return (int) eq_timestamp_date((Timestamp) ts, date);
}

EMSCRIPTEN_KEEPALIVE
int eq_timestamptz_date_w(long long tstz, DateADT date) {
  return (int) eq_timestamptz_date((TimestampTz) tstz, date);
}

EMSCRIPTEN_KEEPALIVE
int ge_date_date_w(DateADT date1, DateADT date2) {
  return (int) ge_date_date(date1, date2);
}

EMSCRIPTEN_KEEPALIVE
int ge_date_timestamp_w(DateADT date, long long ts) {
  return (int) ge_date_timestamp(date, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
int ge_date_timestamptz_w(DateADT date, long long tstz) {
  return (int) ge_date_timestamptz(date, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int ge_timestamp_date_w(long long ts, DateADT date) {
  return (int) ge_timestamp_date((Timestamp) ts, date);
}

EMSCRIPTEN_KEEPALIVE
int ge_timestamptz_date_w(long long tstz, DateADT date) {
  return (int) ge_timestamptz_date((TimestampTz) tstz, date);
}

EMSCRIPTEN_KEEPALIVE
int gt_date_date_w(DateADT date1, DateADT date2) {
  return (int) gt_date_date(date1, date2);
}

EMSCRIPTEN_KEEPALIVE
int gt_date_timestamp_w(DateADT date, long long ts) {
  return (int) gt_date_timestamp(date, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
int gt_date_timestamptz_w(DateADT date, long long tstz) {
  return (int) gt_date_timestamptz(date, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int gt_timestamp_date_w(long long ts, DateADT date) {
  return (int) gt_timestamp_date((Timestamp) ts, date);
}

EMSCRIPTEN_KEEPALIVE
int gt_timestamptz_date_w(long long tstz, DateADT date) {
  return (int) gt_timestamptz_date((TimestampTz) tstz, date);
}

EMSCRIPTEN_KEEPALIVE
int le_date_date_w(DateADT date1, DateADT date2) {
  return (int) le_date_date(date1, date2);
}

EMSCRIPTEN_KEEPALIVE
int le_date_timestamp_w(DateADT date, long long ts) {
  return (int) le_date_timestamp(date, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
int le_date_timestamptz_w(DateADT date, long long tstz) {
  return (int) le_date_timestamptz(date, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int le_timestamp_date_w(long long ts, DateADT date) {
  return (int) le_timestamp_date((Timestamp) ts, date);
}

EMSCRIPTEN_KEEPALIVE
int le_timestamptz_date_w(long long tstz, DateADT date) {
  return (int) le_timestamptz_date((TimestampTz) tstz, date);
}

EMSCRIPTEN_KEEPALIVE
int lt_date_date_w(DateADT date1, DateADT date2) {
  return (int) lt_date_date(date1, date2);
}

EMSCRIPTEN_KEEPALIVE
int lt_date_timestamp_w(DateADT date, long long ts) {
  return (int) lt_date_timestamp(date, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
int lt_date_timestamptz_w(DateADT date, long long tstz) {
  return (int) lt_date_timestamptz(date, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int lt_timestamp_date_w(long long ts, DateADT date) {
  return (int) lt_timestamp_date((Timestamp) ts, date);
}

EMSCRIPTEN_KEEPALIVE
int lt_timestamptz_date_w(long long tstz, DateADT date) {
  return (int) lt_timestamptz_date((TimestampTz) tstz, date);
}

EMSCRIPTEN_KEEPALIVE
int32 minus_date_date_w(DateADT date1, DateADT date2) {
  return minus_date_date(date1, date2);
}

EMSCRIPTEN_KEEPALIVE
DateADT minus_date_int_w(DateADT date, int32 days) {
  return minus_date_int(date, days);
}

EMSCRIPTEN_KEEPALIVE
long long minus_date_interval_w(DateADT date, Interval * span) {
  return minus_date_interval(date, span);
}

EMSCRIPTEN_KEEPALIVE
int ne_date_date_w(DateADT date1, DateADT date2) {
  return (int) ne_date_date(date1, date2);
}

EMSCRIPTEN_KEEPALIVE
int ne_date_timestamp_w(DateADT date, long long ts) {
  return (int) ne_date_timestamp(date, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
int ne_date_timestamptz_w(DateADT date, long long tstz) {
  return (int) ne_date_timestamptz(date, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int ne_timestamp_date_w(long long ts, DateADT date) {
  return (int) ne_timestamp_date((Timestamp) ts, date);
}

EMSCRIPTEN_KEEPALIVE
int ne_timestamptz_date_w(long long tstz, DateADT date) {
  return (int) ne_timestamptz_date((TimestampTz) tstz, date);
}

EMSCRIPTEN_KEEPALIVE
DateADT timestamp_to_date_w(long long ts) {
  return timestamp_to_date((Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
DateADT timestamptz_to_date_w(long long tstz) {
  return timestamptz_to_date((TimestampTz) tstz);
}


/* === pg_float.h === */

EMSCRIPTEN_KEEPALIVE
float8 add_float8_float8_w(float8 num1, float8 num2) {
  return add_float8_float8(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
float8 div_float8_float8_w(float8 num1, float8 num2) {
  return div_float8_float8(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int eq_float8_float8_w(float8 num1, float8 num2) {
  return (int) eq_float8_float8(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
float8 float8_abs_w(float8 num) {
  return float8_abs(num);
}

EMSCRIPTEN_KEEPALIVE
float8 float8_ceil_w(float8 num) {
  return float8_ceil(num);
}

EMSCRIPTEN_KEEPALIVE
int float8_cmp_w(float8 num1, float8 num2) {
  return float8_cmp(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
float8 float8_cos_w(float8 num) {
  return float8_cos(num);
}

EMSCRIPTEN_KEEPALIVE
float8 float8_degrees_w(float8 num) {
  return float8_degrees(num);
}

EMSCRIPTEN_KEEPALIVE
float8 float8_exp_w(float8 num) {
  return float8_exp(num);
}

EMSCRIPTEN_KEEPALIVE
float8 float8_floor_w(float8 num) {
  return float8_floor(num);
}

EMSCRIPTEN_KEEPALIVE
uint32 float8_hash_w(float8 num) {
  return float8_hash(num);
}

EMSCRIPTEN_KEEPALIVE
uint64 float8_hash_extended_w(float8 num, uint64 seed) {
  return float8_hash_extended(num, seed);
}

EMSCRIPTEN_KEEPALIVE
float8 float8_in_w(const char * str) {
  return float8_in(str);
}

EMSCRIPTEN_KEEPALIVE
float8 float8_ln_w(float8 num) {
  return float8_ln(num);
}

EMSCRIPTEN_KEEPALIVE
float8 float8_log10_w(float8 num) {
  return float8_log10(num);
}

EMSCRIPTEN_KEEPALIVE
float8 float8_radians_w(float8 num) {
  return float8_radians(num);
}

EMSCRIPTEN_KEEPALIVE
float8 float8_sin_w(float8 num) {
  return float8_sin(num);
}

EMSCRIPTEN_KEEPALIVE
float8 float8_tan_w(float8 num) {
  return float8_tan(num);
}

EMSCRIPTEN_KEEPALIVE
int ge_float8_float8_w(float8 num1, float8 num2) {
  return (int) ge_float8_float8(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int gt_float8_float8_w(float8 num1, float8 num2) {
  return (int) gt_float8_float8(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int le_float8_float8_w(float8 num1, float8 num2) {
  return (int) le_float8_float8(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int lt_float8_float8_w(float8 num1, float8 num2) {
  return (int) lt_float8_float8(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
float8 minus_float8_float8_w(float8 num1, float8 num2) {
  return minus_float8_float8(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
float8 mul_float8_float8_w(float8 num1, float8 num2) {
  return mul_float8_float8(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int ne_float8_float8_w(float8 num1, float8 num2) {
  return (int) ne_float8_float8(num1, num2);
}


/* === pg_int.h === */

EMSCRIPTEN_KEEPALIVE
int32 add_int32_int32_w(int32 num1, int32 num2) {
  return add_int32_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int64 add_int64_int64_w(int64 num1, int64 num2) {
  return add_int64_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int32 div_int32_int32_w(int32 num1, int32 num2) {
  return div_int32_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int64 div_int64_int64_w(int64 num1, int64 num2) {
  return div_int64_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int eq_int32_int32_w(int32 num1, int32 num2) {
  return (int) eq_int32_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int eq_int32_int64_w(int32 num1, int64 num2) {
  return (int) eq_int32_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int eq_int64_int32_w(int64 num1, int32 num2) {
  return (int) eq_int64_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int eq_int64_int64_w(int64 num1, int64 num2) {
  return (int) eq_int64_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int ge_int32_int32_w(int32 num1, int32 num2) {
  return (int) ge_int32_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int ge_int32_int64_w(int32 num1, int64 num2) {
  return (int) ge_int32_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int ge_int64_int32_w(int64 num1, int32 num2) {
  return (int) ge_int64_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int ge_int64_int64_w(int64 num1, int64 num2) {
  return (int) ge_int64_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int gt_int32_int32_w(int32 num1, int32 num2) {
  return (int) gt_int32_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int gt_int32_int64_w(int32 num1, int64 num2) {
  return (int) gt_int32_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int gt_int64_int32_w(int64 num1, int32 num2) {
  return (int) gt_int64_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int gt_int64_int64_w(int64 num1, int64 num2) {
  return (int) gt_int64_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int32 int32_abs_w(int32 num) {
  return int32_abs(num);
}

EMSCRIPTEN_KEEPALIVE
int int32_cmp_w(int32 l, int32 r) {
  return int32_cmp(l, r);
}

EMSCRIPTEN_KEEPALIVE
uint32 int32_hash_w(int32 val) {
  return int32_hash(val);
}

EMSCRIPTEN_KEEPALIVE
uint64 int32_hash_extended_w(int32 val, uint64 seed) {
  return int32_hash_extended(val, seed);
}

EMSCRIPTEN_KEEPALIVE
int32 int32_in_w(const char * str) {
  return int32_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * int32_out_w(int32 num, size_t * size_out) {
  return int32_out(num, size_out);
}

EMSCRIPTEN_KEEPALIVE
int64 int64_abs_w(int64 num) {
  return int64_abs(num);
}

EMSCRIPTEN_KEEPALIVE
int int64_cmp_w(int64 l, int64 r) {
  return int64_cmp(l, r);
}

EMSCRIPTEN_KEEPALIVE
uint32 int64_hash_w(int64 num) {
  return int64_hash(num);
}

EMSCRIPTEN_KEEPALIVE
uint64 int64_hash_extended_w(int64 num, uint64 seed) {
  return int64_hash_extended(num, seed);
}

EMSCRIPTEN_KEEPALIVE
int64 int64_in_w(const char * str) {
  return int64_in(str);
}

EMSCRIPTEN_KEEPALIVE
char * int64_out_w(int64 num, size_t * size_out) {
  return int64_out(num, size_out);
}

EMSCRIPTEN_KEEPALIVE
int le_int32_int32_w(int32 num1, int32 num2) {
  return (int) le_int32_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int le_int32_int64_w(int32 num1, int64 num2) {
  return (int) le_int32_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int le_int64_int32_w(int64 num1, int32 num2) {
  return (int) le_int64_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int le_int64_int64_w(int64 num1, int64 num2) {
  return (int) le_int64_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int lt_int32_int32_w(int32 num1, int32 num2) {
  return (int) lt_int32_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int lt_int32_int64_w(int32 num1, int64 num2) {
  return (int) lt_int32_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int lt_int64_int32_w(int64 num1, int32 num2) {
  return (int) lt_int64_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int lt_int64_int64_w(int64 num1, int64 num2) {
  return (int) lt_int64_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int32 minus_int32_int32_w(int32 num1, int32 num2) {
  return minus_int32_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int64 minus_int64_int64_w(int64 num1, int64 num2) {
  return minus_int64_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int32 mul_int32_int32_w(int32 num1, int32 num2) {
  return mul_int32_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int64 mul_int64_int64_w(int64 num1, int64 num2) {
  return mul_int64_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int ne_int32_int32_w(int32 num1, int32 num2) {
  return (int) ne_int32_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int ne_int32_int64_w(int32 num1, int64 num2) {
  return (int) ne_int32_int64(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int ne_int64_int32_w(int64 num1, int32 num2) {
  return (int) ne_int64_int32(num1, num2);
}

EMSCRIPTEN_KEEPALIVE
int ne_int64_int64_w(int64 num1, int64 num2) {
  return (int) ne_int64_int64(num1, num2);
}


/* === pg_interval.h === */

EMSCRIPTEN_KEEPALIVE
Interval * add_interval_interval_w(const Interval * interv1, const Interval * interv2) {
  return add_interval_interval(interv1, interv2);
}

EMSCRIPTEN_KEEPALIVE
Interval * div_interval_float8_w(const Interval * interv, float8 factor) {
  return div_interval_float8(interv, factor);
}

EMSCRIPTEN_KEEPALIVE
Interval * interval_copy_w(const Interval * interv) {
  return interval_copy(interv);
}

EMSCRIPTEN_KEEPALIVE
int interval_eq_w(const Interval * interv1, const Interval * interv2) {
  return (int) interval_eq(interv1, interv2);
}

EMSCRIPTEN_KEEPALIVE
int interval_ge_w(const Interval * interv1, const Interval * interv2) {
  return (int) interval_ge(interv1, interv2);
}

EMSCRIPTEN_KEEPALIVE
int interval_gt_w(const Interval * interv1, const Interval * interv2) {
  return (int) interval_gt(interv1, interv2);
}

EMSCRIPTEN_KEEPALIVE
uint32 interval_hash_w(const Interval * interv) {
  return interval_hash(interv);
}

EMSCRIPTEN_KEEPALIVE
uint64 interval_hash_extended_w(const Interval * interv, uint64 seed) {
  return interval_hash_extended(interv, seed);
}

EMSCRIPTEN_KEEPALIVE
int interval_is_finite_w(const Interval * interv) {
  return (int) interval_is_finite(interv);
}

EMSCRIPTEN_KEEPALIVE
Interval * interval_justify_days_w(const Interval * interv) {
  return interval_justify_days(interv);
}

EMSCRIPTEN_KEEPALIVE
Interval * interval_justify_hours_w(const Interval * interv) {
  return interval_justify_hours(interv);
}

EMSCRIPTEN_KEEPALIVE
Interval * interval_justify_interval_w(const Interval * interv) {
  return interval_justify_interval(interv);
}

EMSCRIPTEN_KEEPALIVE
Interval * interval_larger_w(const Interval * interv1, const Interval * interv2) {
  return interval_larger(interv1, interv2);
}

EMSCRIPTEN_KEEPALIVE
int interval_le_w(const Interval * interv1, const Interval * interv2) {
  return (int) interval_le(interv1, interv2);
}

EMSCRIPTEN_KEEPALIVE
int interval_lt_w(const Interval * interv1, const Interval * interv2) {
  return (int) interval_lt(interv1, interv2);
}

EMSCRIPTEN_KEEPALIVE
Interval * interval_make_w(int32 years, int32 months, int32 weeks, int32 days, int32 hours, int32 mins, float8 secs) {
  return interval_make(years, months, weeks, days, hours, mins, secs);
}

EMSCRIPTEN_KEEPALIVE
int interval_ne_w(const Interval * interv1, const Interval * interv2) {
  return (int) interval_ne(interv1, interv2);
}

EMSCRIPTEN_KEEPALIVE
Interval * interval_negate_w(const Interval * interv) {
  return interval_negate(interv);
}

EMSCRIPTEN_KEEPALIVE
float8 interval_part_w(const Interval * interv, const char * units) {
  text *_txt_units = cstring_to_text(units);
  float8 _r = interval_part(interv, _txt_units);
  free(_txt_units);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Interval * interval_scale_w(const Interval * interv, int32 typmod) {
  return interval_scale(interv, typmod);
}

EMSCRIPTEN_KEEPALIVE
Interval * interval_smaller_w(const Interval * interv1, const Interval * interv2) {
  return interval_smaller(interv1, interv2);
}

EMSCRIPTEN_KEEPALIVE
Interval * interval_trunc_w(const Interval * interv, const char * units) {
  text *_txt_units = cstring_to_text(units);
  Interval * _r = interval_trunc(interv, _txt_units);
  free(_txt_units);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Interval * minus_interval_interval_w(const Interval * interv1, const Interval * interv2) {
  return minus_interval_interval(interv1, interv2);
}

EMSCRIPTEN_KEEPALIVE
Interval * mul_float8_interval_w(float8 factor, const Interval * interv) {
  return mul_float8_interval(factor, interv);
}

EMSCRIPTEN_KEEPALIVE
Interval * mul_interval_float8_w(const Interval * interv, float8 factor) {
  return mul_interval_float8(interv, factor);
}


/* === pg_text.h === */

EMSCRIPTEN_KEEPALIVE
int text_eq_w(const char * txt1, const char * txt2) {
  text *_txt_txt1 = cstring_to_text(txt1);
  text *_txt_txt2 = cstring_to_text(txt2);
  int _r = (int) text_eq(_txt_txt1, _txt_txt2);
  free(_txt_txt1);
  free(_txt_txt2);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int text_ge_w(const char * txt1, const char * txt2) {
  text *_txt_txt1 = cstring_to_text(txt1);
  text *_txt_txt2 = cstring_to_text(txt2);
  int _r = (int) text_ge(_txt_txt1, _txt_txt2);
  free(_txt_txt1);
  free(_txt_txt2);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int text_gt_w(const char * txt1, const char * txt2) {
  text *_txt_txt1 = cstring_to_text(txt1);
  text *_txt_txt2 = cstring_to_text(txt2);
  int _r = (int) text_gt(_txt_txt1, _txt_txt2);
  free(_txt_txt1);
  free(_txt_txt2);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
uint32 text_hash_w(const char * txt, Oid collid) {
  text *_txt_txt = cstring_to_text(txt);
  uint32 _r = text_hash(_txt_txt, collid);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
uint64 text_hash_extended_w(const char * txt, uint64 seed, Oid collid) {
  text *_txt_txt = cstring_to_text(txt);
  uint64 _r = text_hash_extended(_txt_txt, seed, collid);
  free(_txt_txt);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int text_le_w(const char * txt1, const char * txt2) {
  text *_txt_txt1 = cstring_to_text(txt1);
  text *_txt_txt2 = cstring_to_text(txt2);
  int _r = (int) text_le(_txt_txt1, _txt_txt2);
  free(_txt_txt1);
  free(_txt_txt2);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int text_lt_w(const char * txt1, const char * txt2) {
  text *_txt_txt1 = cstring_to_text(txt1);
  text *_txt_txt2 = cstring_to_text(txt2);
  int _r = (int) text_lt(_txt_txt1, _txt_txt2);
  free(_txt_txt1);
  free(_txt_txt2);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int text_ne_w(const char * txt1, const char * txt2) {
  text *_txt_txt1 = cstring_to_text(txt1);
  text *_txt_txt2 = cstring_to_text(txt2);
  int _r = (int) text_ne(_txt_txt1, _txt_txt2);
  free(_txt_txt1);
  free(_txt_txt2);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int text_pattern_ge_w(const char * txt1, const char * txt2) {
  text *_txt_txt1 = cstring_to_text(txt1);
  text *_txt_txt2 = cstring_to_text(txt2);
  int _r = (int) text_pattern_ge(_txt_txt1, _txt_txt2);
  free(_txt_txt1);
  free(_txt_txt2);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int text_pattern_gt_w(const char * txt1, const char * txt2) {
  text *_txt_txt1 = cstring_to_text(txt1);
  text *_txt_txt2 = cstring_to_text(txt2);
  int _r = (int) text_pattern_gt(_txt_txt1, _txt_txt2);
  free(_txt_txt1);
  free(_txt_txt2);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int text_pattern_le_w(const char * txt1, const char * txt2) {
  text *_txt_txt1 = cstring_to_text(txt1);
  text *_txt_txt2 = cstring_to_text(txt2);
  int _r = (int) text_pattern_le(_txt_txt1, _txt_txt2);
  free(_txt_txt1);
  free(_txt_txt2);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int text_pattern_lt_w(const char * txt1, const char * txt2) {
  text *_txt_txt1 = cstring_to_text(txt1);
  text *_txt_txt2 = cstring_to_text(txt2);
  int _r = (int) text_pattern_lt(_txt_txt1, _txt_txt2);
  free(_txt_txt1);
  free(_txt_txt2);
  return _r;
}


/* === pg_time.h === */

EMSCRIPTEN_KEEPALIVE
long long date_timetz_to_timestamptz_w(DateADT date, const TimeTzADT * timetz) {
  return date_timetz_to_timestamptz(date, timetz);
}

EMSCRIPTEN_KEEPALIVE
TimeADT interval_to_time_w(const Interval * interv) {
  return interval_to_time(interv);
}

EMSCRIPTEN_KEEPALIVE
TimeADT minus_time_interval_w(TimeADT time, const Interval * interv) {
  return minus_time_interval(time, interv);
}

EMSCRIPTEN_KEEPALIVE
Interval * minus_time_time_w(TimeADT time1, TimeADT time2) {
  return minus_time_time(time1, time2);
}

EMSCRIPTEN_KEEPALIVE
TimeTzADT * minus_timetz_interval_w(const TimeTzADT * timetz, const Interval * interv) {
  return minus_timetz_interval(timetz, interv);
}

EMSCRIPTEN_KEEPALIVE
TimeADT plus_time_interval_w(TimeADT time, Interval * interv) {
  return plus_time_interval(time, interv);
}

EMSCRIPTEN_KEEPALIVE
TimeTzADT * plus_timetz_interval_w(const TimeTzADT * timetz, const Interval * interv) {
  return plus_timetz_interval(timetz, interv);
}

EMSCRIPTEN_KEEPALIVE
int32 time_cmp_w(TimeADT time1, TimeADT time2) {
  return time_cmp(time1, time2);
}

EMSCRIPTEN_KEEPALIVE
int time_eq_w(TimeADT time1, TimeADT time2) {
  return (int) time_eq(time1, time2);
}

EMSCRIPTEN_KEEPALIVE
TimeADT time_from_parts_w(int64 us) {
  return time_from_parts(us);
}

EMSCRIPTEN_KEEPALIVE
int time_ge_w(TimeADT time1, TimeADT time2) {
  return (int) time_ge(time1, time2);
}

EMSCRIPTEN_KEEPALIVE
int time_gt_w(TimeADT time1, TimeADT time2) {
  return (int) time_gt(time1, time2);
}

EMSCRIPTEN_KEEPALIVE
uint32 time_hash_w(TimeADT time) {
  return time_hash(time);
}

EMSCRIPTEN_KEEPALIVE
uint64 time_hash_extended_w(TimeADT time, int32 seed) {
  return time_hash_extended(time, seed);
}

EMSCRIPTEN_KEEPALIVE
TimeADT time_larger_w(TimeADT time1, TimeADT time2) {
  return time_larger(time1, time2);
}

EMSCRIPTEN_KEEPALIVE
int time_le_w(TimeADT time1, TimeADT time2) {
  return (int) time_le(time1, time2);
}

EMSCRIPTEN_KEEPALIVE
int time_lt_w(TimeADT time1, TimeADT time2) {
  return (int) time_lt(time1, time2);
}

EMSCRIPTEN_KEEPALIVE
TimeADT time_make_w(int tm_hour, int tm_min, double sec) {
  return time_make(tm_hour, tm_min, sec);
}

EMSCRIPTEN_KEEPALIVE
int time_ne_w(TimeADT time1, TimeADT time2) {
  return (int) time_ne(time1, time2);
}

EMSCRIPTEN_KEEPALIVE
int time_overlaps_w(TimeADT ts1, TimeADT te1, TimeADT ts2, TimeADT te2) {
  return (int) time_overlaps(ts1, te1, ts2, te2);
}

EMSCRIPTEN_KEEPALIVE
float8 time_part_w(TimeADT time, const char * units) {
  text *_txt_units = cstring_to_text(units);
  float8 _r = time_part(time, _txt_units);
  free(_txt_units);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TimeADT time_scale_w(TimeADT date, int32 typmod) {
  return time_scale(date, typmod);
}

EMSCRIPTEN_KEEPALIVE
TimeADT time_smaller_w(TimeADT time1, TimeADT time2) {
  return time_smaller(time1, time2);
}

EMSCRIPTEN_KEEPALIVE
Interval * time_to_interval_w(TimeADT time) {
  return time_to_interval(time);
}

EMSCRIPTEN_KEEPALIVE
int time_to_parts_w(TimeADT time, int64 * us) {
  return (int) time_to_parts(time, us);
}

EMSCRIPTEN_KEEPALIVE
TimeTzADT * time_to_timetz_w(TimeADT time) {
  return time_to_timetz(time);
}

EMSCRIPTEN_KEEPALIVE
TimeADT timestamp_to_time_w(long long ts) {
  return timestamp_to_time((Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
TimeADT timestamptz_to_time_w(long long tztz) {
  return timestamptz_to_time((TimestampTz) tztz);
}

EMSCRIPTEN_KEEPALIVE
TimeTzADT * timestamptz_to_timetz_w(long long tztz) {
  return timestamptz_to_timetz((TimestampTz) tztz);
}

EMSCRIPTEN_KEEPALIVE
TimeTzADT * timetz_at_local_w(const TimeTzADT * timetz) {
  return timetz_at_local(timetz);
}

EMSCRIPTEN_KEEPALIVE
int32 timetz_cmp_w(const TimeTzADT * timetz1, const TimeTzADT * timetz2) {
  return timetz_cmp(timetz1, timetz2);
}

EMSCRIPTEN_KEEPALIVE
int timetz_eq_w(const TimeTzADT * timetz1, const TimeTzADT * timetz2) {
  return (int) timetz_eq(timetz1, timetz2);
}

EMSCRIPTEN_KEEPALIVE
int timetz_ge_w(const TimeTzADT * timetz1, const TimeTzADT * timetz2) {
  return (int) timetz_ge(timetz1, timetz2);
}

EMSCRIPTEN_KEEPALIVE
int timetz_gt_w(const TimeTzADT * timetz1, const TimeTzADT * timetz2) {
  return (int) timetz_gt(timetz1, timetz2);
}

EMSCRIPTEN_KEEPALIVE
uint32 timetz_hash_w(const TimeTzADT * timetz) {
  return timetz_hash(timetz);
}

EMSCRIPTEN_KEEPALIVE
uint64 timetz_hash_extended_w(const TimeTzADT * timetz, int64 seed) {
  return timetz_hash_extended(timetz, seed);
}

EMSCRIPTEN_KEEPALIVE
TimeTzADT * timetz_in_w(const char * str, int32 typmod) {
  return timetz_in(str, typmod);
}

EMSCRIPTEN_KEEPALIVE
TimeTzADT * timetz_izone_w(const TimeTzADT * timetz, const Interval * zone) {
  return timetz_izone(timetz, zone);
}

EMSCRIPTEN_KEEPALIVE
TimeTzADT * timetz_larger_w(const TimeTzADT * timetz1, const TimeTzADT * timetz2) {
  return timetz_larger(timetz1, timetz2);
}

EMSCRIPTEN_KEEPALIVE
int timetz_le_w(const TimeTzADT * timetz1, const TimeTzADT * timetz2) {
  return (int) timetz_le(timetz1, timetz2);
}

EMSCRIPTEN_KEEPALIVE
int timetz_lt_w(const TimeTzADT * timetz1, const TimeTzADT * timetz2) {
  return (int) timetz_lt(timetz1, timetz2);
}

EMSCRIPTEN_KEEPALIVE
int timetz_ne_w(const TimeTzADT * timetz1, const TimeTzADT * timetz2) {
  return (int) timetz_ne(timetz1, timetz2);
}

EMSCRIPTEN_KEEPALIVE
TimeTzADT * timetz_copy_w(const TimeTzADT * timetz) {
  return timetz_copy(timetz);
}

EMSCRIPTEN_KEEPALIVE
TimeTzADT * timetz_from_parts_w(int64 us, int32 offset) {
  return timetz_from_parts(us, offset);
}

EMSCRIPTEN_KEEPALIVE
char * timetz_out_w(const TimeTzADT * timetz, size_t * size_out) {
  return timetz_out(timetz, size_out);
}

EMSCRIPTEN_KEEPALIVE
int timetz_overlaps_w(const TimeTzADT * ts1, const TimeTzADT * te1, const TimeTzADT * ts2, const TimeTzADT * te2) {
  return (int) timetz_overlaps(ts1, te1, ts2, te2);
}

EMSCRIPTEN_KEEPALIVE
float8 timetz_part_w(const TimeTzADT * timetz, const char * units) {
  text *_txt_units = cstring_to_text(units);
  float8 _r = timetz_part(timetz, _txt_units);
  free(_txt_units);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
TimeTzADT * timetz_scale_w(const TimeTzADT * timetz, int32 typmod) {
  return timetz_scale(timetz, typmod);
}

EMSCRIPTEN_KEEPALIVE
TimeTzADT * timetz_smaller_w(const TimeTzADT * timetz1, const TimeTzADT * timetz2) {
  return timetz_smaller(timetz1, timetz2);
}

EMSCRIPTEN_KEEPALIVE
int timetz_to_parts_w(const TimeTzADT * timetz, int64 * us, int32 * offset) {
  return (int) timetz_to_parts(timetz, us, offset);
}

EMSCRIPTEN_KEEPALIVE
TimeADT timetz_to_time_w(const TimeTzADT * timetz) {
  return timetz_to_time(timetz);
}

EMSCRIPTEN_KEEPALIVE
TimeTzADT * timetz_zone_w(const TimeTzADT * timetz, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  TimeTzADT * _r = timetz_zone(timetz, _txt_zone);
  free(_txt_zone);
  return _r;
}


/* === pg_timestamp.h === */

EMSCRIPTEN_KEEPALIVE
long long add_timestamp_interval_w(long long ts, const Interval * interv) {
  return add_timestamp_interval((Timestamp) ts, interv);
}

EMSCRIPTEN_KEEPALIVE
long long add_timestamptz_interval_w(long long tstz, const Interval * interv) {
  return add_timestamptz_interval((TimestampTz) tstz, interv);
}

EMSCRIPTEN_KEEPALIVE
long long add_timestamptz_interval_at_zone_w(long long tstz, const Interval * interv, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  long long _r = add_timestamptz_interval_at_zone((TimestampTz) tstz, interv, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int32 cmp_timestamp_timestamp_w(long long ts1, long long ts2) {
  return cmp_timestamp_timestamp((Timestamp) ts1, (Timestamp) ts2);
}

EMSCRIPTEN_KEEPALIVE
int32 cmp_timestamp_timestamptz_w(long long ts, long long tstz) {
  return cmp_timestamp_timestamptz((Timestamp) ts, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int32 cmp_timestamptz_timestamp_w(long long tstz, long long ts) {
  return cmp_timestamptz_timestamp((TimestampTz) tstz, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
int eq_timestamp_timestamp_w(long long ts1, long long ts2) {
  return (int) eq_timestamp_timestamp((Timestamp) ts1, (Timestamp) ts2);
}

EMSCRIPTEN_KEEPALIVE
int eq_timestamp_timestamptz_w(long long ts, long long tstz) {
  return (int) eq_timestamp_timestamptz((Timestamp) ts, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int eq_timestamptz_timestamp_w(long long tstz, long long ts) {
  return (int) eq_timestamptz_timestamp((TimestampTz) tstz, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
int eq_timestamptz_timestamptz_w(long long tstz1, long long tstz2) {
  return (int) eq_timestamptz_timestamptz((TimestampTz) tstz1, (TimestampTz) tstz2);
}

EMSCRIPTEN_KEEPALIVE
long long float8_to_timestamptz_w(float8 seconds) {
  return float8_to_timestamptz(seconds);
}

EMSCRIPTEN_KEEPALIVE
int gt_timestamp_timestamp_w(long long ts1, long long ts2) {
  return (int) gt_timestamp_timestamp((Timestamp) ts1, (Timestamp) ts2);
}

EMSCRIPTEN_KEEPALIVE
int gt_timestamp_timestamptz_w(long long ts, long long tstz) {
  return (int) gt_timestamp_timestamptz((Timestamp) ts, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int gt_timestamptz_timestamp_w(long long tstz, long long ts) {
  return (int) gt_timestamptz_timestamp((TimestampTz) tstz, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
int ge_timestamp_timestamp_w(long long ts1, long long ts2) {
  return (int) ge_timestamp_timestamp((Timestamp) ts1, (Timestamp) ts2);
}

EMSCRIPTEN_KEEPALIVE
int ge_timestamp_timestamptz_w(long long ts, long long tstz) {
  return (int) ge_timestamp_timestamptz((Timestamp) ts, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int ge_timestamptz_timestamp_w(long long tstz, long long ts) {
  return (int) ge_timestamptz_timestamp((TimestampTz) tstz, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
int le_timestamp_timestamp_w(long long ts1, long long ts2) {
  return (int) le_timestamp_timestamp((Timestamp) ts1, (Timestamp) ts2);
}

EMSCRIPTEN_KEEPALIVE
int le_timestamp_timestamptz_w(long long ts, long long tstz) {
  return (int) le_timestamp_timestamptz((Timestamp) ts, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int le_timestamptz_timestamp_w(long long tstz, long long ts) {
  return (int) le_timestamptz_timestamp((TimestampTz) tstz, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
int lt_timestamp_timestamp_w(long long ts1, long long ts2) {
  return (int) lt_timestamp_timestamp((Timestamp) ts1, (Timestamp) ts2);
}

EMSCRIPTEN_KEEPALIVE
int lt_timestamp_timestamptz_w(long long ts, long long tstz) {
  return (int) lt_timestamp_timestamptz((Timestamp) ts, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int lt_timestamptz_timestamp_w(long long tstz, long long ts) {
  return (int) lt_timestamptz_timestamp((TimestampTz) tstz, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
long long minus_timestamp_interval_w(long long ts, const Interval * interv) {
  return minus_timestamp_interval((Timestamp) ts, interv);
}

EMSCRIPTEN_KEEPALIVE
Interval * minus_timestamp_timestamp_w(long long ts1, long long ts2) {
  return minus_timestamp_timestamp((Timestamp) ts1, (Timestamp) ts2);
}

EMSCRIPTEN_KEEPALIVE
long long minus_timestamptz_interval_w(long long tstz, const Interval * interv) {
  return minus_timestamptz_interval((TimestampTz) tstz, interv);
}

EMSCRIPTEN_KEEPALIVE
long long minus_timestamptz_interval_at_zone_w(long long tstz, const Interval * interv, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  long long _r = minus_timestamptz_interval_at_zone((TimestampTz) tstz, interv, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Interval * minus_timestamptz_timestamptz_w(long long tstz1, long long tstz2) {
  return minus_timestamptz_timestamptz((TimestampTz) tstz1, (TimestampTz) tstz2);
}

EMSCRIPTEN_KEEPALIVE
int ne_timestamp_timestamp_w(long long ts1, long long ts2) {
  return (int) ne_timestamp_timestamp((Timestamp) ts1, (Timestamp) ts2);
}

EMSCRIPTEN_KEEPALIVE
int ne_timestamp_timestamptz_w(long long ts, long long tstz) {
  return (int) ne_timestamp_timestamptz((Timestamp) ts, (TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
int ne_timestamptz_timestamp_w(long long tstz, long long ts) {
  return (int) ne_timestamptz_timestamp((TimestampTz) tstz, (Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
Interval * timestamp_age_w(long long ts1, long long ts2) {
  return timestamp_age((Timestamp) ts1, (Timestamp) ts2);
}

EMSCRIPTEN_KEEPALIVE
long long timestamp_at_local_w(long long ts) {
  return timestamp_at_local((Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
long long timestamp_bin_w(long long ts, const Interval * stride, long long origin) {
  return timestamp_bin((Timestamp) ts, stride, (Timestamp) origin);
}

EMSCRIPTEN_KEEPALIVE
uint32 timestamp_hash_w(long long ts) {
  return timestamp_hash((Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
uint64 timestamp_hash_extended_w(long long tstz, uint64 seed) {
  return timestamp_hash_extended((TimestampTz) tstz, seed);
}

EMSCRIPTEN_KEEPALIVE
int timestamp_is_finite_w(long long ts) {
  return (int) timestamp_is_finite((Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
long long timestamp_izone_w(long long ts, const Interval * zone) {
  return timestamp_izone((Timestamp) ts, zone);
}

EMSCRIPTEN_KEEPALIVE
char * time_of_day_w() {
  text *_t = time_of_day();
  if (!_t) return NULL;
  char *_s;
  _s = text_to_cstring(_t);
  free(_t);
  return _s;
}

EMSCRIPTEN_KEEPALIVE
long long timestamp_larger_w(long long ts1, long long ts2) {
  return timestamp_larger((Timestamp) ts1, (Timestamp) ts2);
}

EMSCRIPTEN_KEEPALIVE
long long timestamp_make_w(int32 year, int32 month, int32 mday, int32 hour, int32 min, float8 sec) {
  return timestamp_make(year, month, mday, hour, min, sec);
}

EMSCRIPTEN_KEEPALIVE
int timestamp_overlaps_w(long long ts1, long long te1, long long ts2, long long te2) {
  return (int) timestamp_overlaps((Timestamp) ts1, (Timestamp) te1, (Timestamp) ts2, (Timestamp) te2);
}

EMSCRIPTEN_KEEPALIVE
float8 timestamp_part_w(long long ts, const char * units) {
  text *_txt_units = cstring_to_text(units);
  float8 _r = timestamp_part((Timestamp) ts, _txt_units);
  free(_txt_units);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
long long timestamp_scale_w(long long ts, int32 typmod) {
  return timestamp_scale((Timestamp) ts, typmod);
}

EMSCRIPTEN_KEEPALIVE
long long timestamp_smaller_w(long long ts1, long long ts2) {
  return timestamp_smaller((Timestamp) ts1, (Timestamp) ts2);
}

EMSCRIPTEN_KEEPALIVE
long long timestamp_to_timestamptz_w(long long ts) {
  return timestamp_to_timestamptz((Timestamp) ts);
}

EMSCRIPTEN_KEEPALIVE
long long timestamp_trunc_w(long long ts, const char * units) {
  text *_txt_units = cstring_to_text(units);
  long long _r = timestamp_trunc((Timestamp) ts, _txt_units);
  free(_txt_units);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
long long timestamp_zone_w(long long ts, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  long long _r = timestamp_zone((Timestamp) ts, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
Interval * timestamptz_age_w(long long tstz1, long long tstz2) {
  return timestamptz_age((TimestampTz) tstz1, (TimestampTz) tstz2);
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_at_local_w(long long tstz) {
  return timestamptz_at_local((TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_bin_w(long long tstz, const Interval * stride, long long origin) {
  return timestamptz_bin((TimestampTz) tstz, stride, (TimestampTz) origin);
}

EMSCRIPTEN_KEEPALIVE
uint32 timestamptz_hash_w(long long tstz) {
  return timestamptz_hash((TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
uint64 timestamptz_hash_extended_w(long long tstz, uint64 seed) {
  return timestamptz_hash_extended((TimestampTz) tstz, seed);
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_izone_w(long long tstz, const Interval * zone) {
  return timestamptz_izone((TimestampTz) tstz, zone);
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_make_w(int32 year, int32 month, int32 day, int32 hour, int32 min, float8 sec) {
  return timestamptz_make(year, month, day, hour, min, sec);
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_make_at_timezone_w(int32 year, int32 month, int32 day, int32 hour, int32 min, float8 sec, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  long long _r = timestamptz_make_at_timezone(year, month, day, hour, min, sec, _txt_zone);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
int timestamptz_overlaps_w(long long ts1, long long te1, long long ts2, long long te2) {
  return (int) timestamptz_overlaps((TimestampTz) ts1, (TimestampTz) te1, (TimestampTz) ts2, (TimestampTz) te2);
}

EMSCRIPTEN_KEEPALIVE
float8 timestamptz_part_w(long long tstz, const char * units) {
  text *_txt_units = cstring_to_text(units);
  float8 _r = timestamptz_part((TimestampTz) tstz, _txt_units);
  free(_txt_units);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_scale_w(long long tstz, int32 typmod) {
  return timestamptz_scale((TimestampTz) tstz, typmod);
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_shift_w(long long tstz, const Interval * interv) {
  return timestamptz_shift((TimestampTz) tstz, interv);
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_to_timestamp_w(long long tstz) {
  return timestamptz_to_timestamp((TimestampTz) tstz);
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_trunc_w(long long tstz, const char * units) {
  text *_txt_units = cstring_to_text(units);
  long long _r = timestamptz_trunc((TimestampTz) tstz, _txt_units);
  free(_txt_units);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_trunc_zone_w(long long tstz, const char * units, const char * zone) {
  text *_txt_units = cstring_to_text(units);
  text *_txt_zone = cstring_to_text(zone);
  long long _r = timestamptz_trunc_zone((TimestampTz) tstz, _txt_units, _txt_zone);
  free(_txt_units);
  free(_txt_zone);
  return _r;
}

EMSCRIPTEN_KEEPALIVE
long long timestamptz_zone_w(long long tstz, const char * zone) {
  text *_txt_zone = cstring_to_text(zone);
  long long _r = timestamptz_zone((TimestampTz) tstz, _txt_zone);
  free(_txt_zone);
  return _r;
}

